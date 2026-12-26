package channels

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/chatcepat/gateway/internal/contracts"
)

// telegramBase is a variable so tests can point it at a local server.
var telegramBase = "https://api.telegram.org"

// Bot API limits, counted in UTF-16 units.
const (
	telegramTextMax    = 4096
	telegramCaptionMax = 1024
)

type Telegram struct {
	http *http.Client
}

func NewTelegram() *Telegram {
	// Long enough to upload a 16 MB document.
	return &Telegram{http: &http.Client{Timeout: 60 * time.Second}}
}

func (t *Telegram) Type() contracts.ChannelType { return contracts.ChannelTypeTelegram }

func (t *Telegram) Send(ctx context.Context, cmd contracts.OutboundCommand, creds Credentials) (string, error) {
	token := creds.String("bot_token")
	if token == "" {
		return "", fmt.Errorf("telegram: bot_token kosong")
	}
	body := ""
	if cmd.Body != nil {
		body = *cmd.Body
	}

	type request struct {
		method string
		fields map[string]string
		file   *contracts.Media // uploaded as "document"
	}
	var reqs []request
	texts := splitText(body, telegramTextMax)
	if media := outboundMedia(cmd); media != nil {
		r := request{fields: map[string]string{}}
		// By URL Telegram only takes these types reliably; anything else is uploaded.
		switch mime := baseMime(media.Mime); {
		case strings.HasPrefix(mime, "image/") && mime != "image/gif":
			r.method, r.fields["photo"] = "sendPhoto", media.Url
		case mime == "video/mp4":
			r.method, r.fields["video"] = "sendVideo", media.Url
		case mime == "audio/mpeg", mime == "audio/mp4":
			r.method, r.fields["audio"] = "sendAudio", media.Url
		case mime == "audio/ogg":
			r.method, r.fields["voice"] = "sendVoice", media.Url
		default:
			r.method, r.file = "sendDocument", media
		}
		// A caption that is too long follows as normal text messages.
		if caption := splitText(body, telegramCaptionMax); len(caption) == 1 {
			r.fields["caption"] = caption[0]
			texts = nil
		}
		reqs = append(reqs, r)
	}
	for _, text := range texts {
		reqs = append(reqs, request{method: "sendMessage", fields: map[string]string{"text": text}})
	}
	if len(reqs) == 0 {
		return "", fmt.Errorf("telegram: pesan kosong")
	}
	reqs[len(reqs)-1].fields["reply_markup"] = telegramKeyboard(cmd.Buttons)

	if cmd.Humanize != nil && *cmd.Humanize {
		// Best effort. Telegram shows "typing" for 5 seconds at most.
		_ = t.sendTyping(ctx, token, cmd.To.ExternalId)
		if !humanPause(ctx, min(typingDelay(len(body)), 5*time.Second)) {
			return "", ctx.Err()
		}
	}

	firstID := ""
	for _, r := range reqs {
		r.fields["chat_id"] = cmd.To.ExternalId
		id, err := t.call(ctx, token, r.method, r.fields, r.file)
		if err != nil {
			if firstID != "" {
				// %v drops the retryable mark: a retry would send the first part twice.
				return "", fmt.Errorf("sebagian pesan sudah terkirim: %v", err)
			}
			return "", err
		}
		if firstID == "" {
			firstID = fmt.Sprintf("tg:%s:%d", cmd.To.ExternalId, id)
		}
	}
	return firstID, nil
}

// Typing shows "typing" for about 5 seconds; the engine repeats the signal.
func (t *Telegram) Typing(ctx context.Context, sig contracts.TypingSignal, creds Credentials) error {
	token := creds.String("bot_token")
	if token == "" {
		return fmt.Errorf("telegram: bot_token kosong")
	}
	return t.sendTyping(ctx, token, sig.To.ExternalId)
}

func (t *Telegram) sendTyping(ctx context.Context, token, chatID string) error {
	_, err := t.call(ctx, token, "sendChatAction", map[string]string{"chat_id": chatID, "action": "typing"}, nil)
	return err
}

// telegramKeyboard shows options as reply buttons: a tap sends the label as a normal
// message, which menus already accept. Without options it clears a leftover menu.
func telegramKeyboard(buttons *contracts.OutboundCommandButtons) string {
	markup := map[string]any{"remove_keyboard": true}
	if buttons != nil && len(*buttons) > 0 {
		rows := make([][]map[string]string, 0, len(*buttons))
		for _, b := range *buttons {
			rows = append(rows, []map[string]string{{"text": b.Title}})
		}
		markup = map[string]any{"keyboard": rows, "resize_keyboard": true, "one_time_keyboard": true}
	}
	raw, _ := json.Marshal(markup)
	return string(raw)
}

// splitText cuts s into parts of at most limit UTF-16 units, at a space or line break
// when there is one in the second half of the part. Blank text gives no parts.
func splitText(s string, limit int) []string {
	var parts []string
	for s != "" {
		cut, soft, units := len(s), 0, 0
		for i, r := range s {
			if units += utf16.RuneLen(r); units > limit {
				cut = i
				break
			}
			if r == ' ' || r == '\n' {
				soft = i + 1
			}
		}
		if cut < len(s) && soft > cut/2 {
			cut = soft
		}
		if part := strings.TrimSpace(s[:cut]); part != "" {
			parts = append(parts, part)
		}
		s = s[cut:]
	}
	return parts
}

// call runs one Bot API method and returns the id of the sent message.
func (t *Telegram) call(ctx context.Context, token, method string, fields map[string]string, file *contracts.Media) (int64, error) {
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	for k, v := range fields {
		_ = mw.WriteField(k, v) // writes to memory, cannot fail
	}
	if file != nil {
		data, err := fetchMedia(ctx, file.Url)
		if err != nil {
			return 0, err
		}
		name := file.Url[strings.LastIndex(file.Url, "/")+1:]
		if file.Filename != nil && *file.Filename != "" {
			name = *file.Filename
		}
		part, err := mw.CreateFormFile("document", name)
		if err != nil {
			return 0, err
		}
		_, _ = part.Write(data)
	}
	_ = mw.Close()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, telegramBase+"/bot"+token+"/"+method, &buf)
	if err != nil {
		return 0, fmt.Errorf("telegram: bot_token tidak valid") // err would show the token
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := t.http.Do(req)
	if err != nil {
		return 0, sendError(err)
	}
	defer resp.Body.Close()

	var out struct {
		OK          bool            `json:"ok"`
		Result      json.RawMessage `json:"result"` // a message, or true for sendChatAction
		Description string          `json:"description"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return 0, err
	}
	if !out.OK {
		return 0, rejected(fmt.Errorf("telegram: %s", out.Description), resp.StatusCode, 0)
	}
	var msg struct {
		MessageID int64 `json:"message_id"`
	}
	_ = json.Unmarshal(out.Result, &msg)
	return msg.MessageID, nil
}

// TelegramFile is an attachment in a Telegram update.
type TelegramFile struct {
	FileID   string `json:"file_id"`
	MimeType string `json:"mime_type"`
	FileName string `json:"file_name"`
}

// AttachTelegram stores a file a customer sent to a bot and puts it on inb. Best effort,
// like Attach: on failure the placeholder text already in the message stays.
func (m *MetaMedia) AttachTelegram(ctx context.Context, channelID, token, caption string, f TelegramFile, inb *contracts.InboundMessage) {
	if m == nil || f.FileID == "" {
		return
	}
	body, _, err := m.get(ctx, telegramBase+"/bot"+token+"/getFile?file_id="+url.QueryEscape(f.FileID), "")
	var out struct {
		Result struct {
			FilePath string `json:"file_path"`
		} `json:"result"`
	}
	if err == nil {
		err = json.Unmarshal(body, &out)
	}
	if err != nil || out.Result.FilePath == "" {
		log.Printf("lampiran telegram channel %s tidak bisa diunduh: %v", channelID, err)
		return
	}
	p := ParsedInbound{Inbound: *inb, media: &inboundMedia{
		url:  telegramBase + "/file/bot" + token + "/" + out.Result.FilePath,
		mime: f.MimeType, filename: f.FileName, caption: caption,
	}}
	m.Attach(ctx, channelID, "", &p)
	*inb = p.Inbound
}
