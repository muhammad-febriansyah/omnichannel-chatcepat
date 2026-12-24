package channels

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/chatcepat/gateway/internal/contracts"
)

// inboundMedia points at an attachment in a Meta webhook. WhatsApp sends an id that
// must be exchanged for a link; Messenger/Instagram send the link itself.
type inboundMedia struct {
	id, url, mime, filename, caption string
}

// messengerAttachment = message.attachments[] in a Messenger/Instagram webhook.
type messengerAttachment struct {
	Type    string `json:"type"`
	Payload struct {
		URL string `json:"url"`
	} `json:"payload"`
}

// messengerContent returns the text to show plus the downloadable file, if any. Without
// text the attachment kind becomes the text, so agents always see that something came in.
func messengerContent(text string, atts []messengerAttachment) (string, *inboundMedia) {
	if len(atts) == 0 {
		return text, nil
	}
	a := atts[0]
	label, downloadable := "📎 [Lampiran]", false
	switch a.Type {
	case "image":
		label, downloadable = "📷 [Gambar]", true
	case "video":
		label, downloadable = "🎬 [Video]", true
	case "audio":
		label, downloadable = "🎤 [Pesan suara]", true
	case "file":
		label, downloadable = "📄 [Dokumen]", true
	}
	var media *inboundMedia
	if downloadable && a.Payload.URL != "" {
		media = &inboundMedia{url: a.Payload.URL, caption: text}
	}
	if len(atts) > 1 {
		label = fmt.Sprintf("%s (+%d lampiran lain)", label, len(atts)-1)
	}
	if text == "" {
		text = label
	}
	return text, media
}

// MetaMedia copies attachments customers send to our own storage: Meta's links expire
// and WhatsApp's need the channel token.
type MetaMedia struct {
	base string
	http *http.Client
	sink MediaSink
}

// NewMetaMedia returns nil without a sink: attachments then stay a text placeholder.
func NewMetaMedia(sink MediaSink) *MetaMedia {
	if sink == nil {
		return nil
	}
	return &MetaMedia{base: graphBase, http: &http.Client{Timeout: 15 * time.Second}, sink: sink}
}

// Attach stores p's attachment and puts it on the inbound message. Best effort: on any
// failure the placeholder text already in the message is what the agent sees.
func (m *MetaMedia) Attach(ctx context.Context, channelID, token string, p *ParsedInbound) {
	if m == nil || p.media == nil {
		return
	}
	// Meta retries webhooks that answer slowly, so give up early.
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	stored, err := m.store(ctx, channelID, token, *p.media)
	if err != nil {
		log.Printf("lampiran masuk channel %s tidak tersimpan: %v", channelID, err)
		return
	}
	p.Inbound.Media = stored
	p.Inbound.Type = contracts.InboundMessageTypeFile
	if strings.HasPrefix(stored.Mime, "image/") {
		p.Inbound.Type = contracts.InboundMessageTypeImage
	}
	p.Inbound.Body = optStr(p.media.caption)
}

func (m *MetaMedia) store(ctx context.Context, channelID, token string, ref inboundMedia) (*contracts.Media, error) {
	link, auth := ref.url, ""
	if ref.id != "" {
		auth = token
		body, _, err := m.get(ctx, m.base+"/"+ref.id, auth)
		if err != nil {
			return nil, err
		}
		var meta struct {
			URL string `json:"url"`
		}
		if err := json.Unmarshal(body, &meta); err != nil || meta.URL == "" {
			return nil, fmt.Errorf("link media kosong")
		}
		link = meta.URL
	}
	data, mime, err := m.get(ctx, link, auth)
	if err != nil {
		return nil, err
	}
	if ref.mime != "" {
		mime = ref.mime
	}
	mime = baseMime(mime)
	name := ref.filename
	if name == "" {
		name = "lampiran"
	}
	saved, err := m.sink.SaveInboundMedia(ctx, channelID, data, mime, name)
	if err != nil {
		return nil, err
	}
	return &contracts.Media{Url: saved, Mime: mime, Filename: contracts.MediaFilename(optStr(ref.filename))}, nil
}

// get downloads at most maxMediaBytes. Errors never include the URL (it can be signed).
func (m *MetaMedia) get(ctx context.Context, link, token string) ([]byte, string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, link, nil)
	if err != nil {
		return nil, "", fmt.Errorf("link media tidak valid")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := m.http.Do(req)
	if err != nil {
		return nil, "", sendError(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("unduh media: HTTP %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxMediaBytes+1))
	if err != nil {
		return nil, "", sendError(err)
	}
	if len(data) > maxMediaBytes {
		return nil, "", fmt.Errorf("lampiran melebihi 16 MB")
	}
	return data, resp.Header.Get("Content-Type"), nil
}
