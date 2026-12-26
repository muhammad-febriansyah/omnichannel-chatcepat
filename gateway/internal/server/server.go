// Package server: HTTP publik gateway — webhook receiver + WS. Lihat docs/prd/09.
package server

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/chatcepat/gateway/internal/bus"
	"github.com/chatcepat/gateway/internal/channels"
	"github.com/chatcepat/gateway/internal/contracts"
	"github.com/chatcepat/gateway/internal/omnichannel"
	"github.com/chatcepat/gateway/internal/social"
	"github.com/chatcepat/gateway/internal/ws"
)

type Server struct {
	Bus           *bus.Bus
	Omnichannel   *omnichannel.Service
	Resolver      channels.Resolver
	WS            *ws.Handler
	WA            *channels.Whatsmeow
	MetaAppSecret string
	MetaVerifyTok string
	SocialAPI     *social.API
	// Profiles fills in the sender name of Messenger/Instagram DMs (nil = skip).
	Profiles *channels.ProfileFetcher
	// Media stores attachments from Meta and Telegram webhooks (nil = text placeholder only).
	Media *channels.MetaMedia
	// Status saves a channel's connection status (nil = skip).
	Status channels.ChannelStatusSink
	// Posts publishes Facebook/Instagram posts (nil = off).
	Posts *channels.PostPublisher
	// ServiceToken protects the endpoints only our own web app calls (X-Service-Token).
	ServiceToken string
	// DevAPI opens /api/ without the token, for the local /omnichannel test console.
	DevAPI bool
}

// internalOnly refuses callers without the service token. An empty token refuses all.
func (s *Server) internalOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got := r.Header.Get("X-Service-Token")
		if s.ServiceToken == "" || subtle.ConstantTimeCompare([]byte(got), []byte(s.ServiceToken)) != 1 {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	})
	mux.HandleFunc("/webhooks/meta/wa", s.handleMetaWA)
	mux.HandleFunc("/webhooks/meta/ig", s.handleMessenger)                         // Instagram DM
	mux.HandleFunc("/webhooks/meta/fb", s.handleMessenger)                         // Facebook Messenger
	mux.HandleFunc("/webhooks/telegram/", s.handleTelegram)                        // /webhooks/telegram/{channel_id}
	mux.Handle("/channels/", s.internalOnly(http.HandlerFunc(s.handleChannelOps))) // connect-unofficial (QR)
	mux.Handle("/posts/publish", s.internalOnly(http.HandlerFunc(s.handlePublishPost)))
	if s.WS != nil {
		mux.Handle("/ws", s.WS)
	}
	if s.Omnichannel != nil {
		api := http.StripPrefix("/api", s.Omnichannel.Handler())
		if !s.DevAPI {
			api = s.internalOnly(api)
		}
		mux.Handle("/api/", api)
	}
	if s.SocialAPI != nil {
		handler := http.StripPrefix("/api", s.SocialAPI.Handler())
		for _, pattern := range []string{
			"/api/accounts", "/api/accounts/",
			"/api/jobs", "/api/jobs/",
			"/api/automation", "/api/automation/",
			"/api/dashboard/stats",
		} {
			mux.Handle(pattern, handler)
		}
	}
	return mux
}

// --- Meta WA Cloud ---

func (s *Server) handleMetaWA(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet {
		q := r.URL.Query()
		challenge, ok := channels.VerifyChallenge(
			s.MetaVerifyTok, q.Get("hub.mode"), q.Get("hub.verify_token"), q.Get("hub.challenge"),
		)
		if !ok {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		_, _ = w.Write([]byte(challenge))
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		http.Error(w, "bad body", http.StatusBadRequest)
		return
	}
	if !channels.VerifySignature(s.MetaAppSecret, body, r.Header.Get("X-Hub-Signature-256")) {
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}

	parsed, err := channels.ParseWhatsAppCloud(body)
	if err != nil {
		// Same as Messenger: acknowledge signed-but-unreadable payloads so Meta does
		// not keep retrying and eventually disable the webhook.
		log.Printf("meta webhook: payload WhatsApp tidak terbaca, diabaikan: %v", err)
		w.WriteHeader(http.StatusOK)
		return
	}
	for _, p := range parsed {
		cid, info, err := s.Resolver.LookupByExternal(r.Context(), contracts.ChannelTypeWaOfficial, p.PhoneNumberID)
		if err != nil {
			log.Printf("meta webhook: %v", err)
			continue
		}
		s.Media.Attach(r.Context(), cid, info.Credentials.String("access_token"), &p)
		inb := p.Inbound
		inb.ChannelId = cid
		inb.EventId = newEventID()
		inb.DedupKey = cid + ":" + inb.ProviderMessageId
		if _, err := s.Bus.PublishInbound(r.Context(), &inb); err != nil {
			log.Printf("publish inbound gagal: %v", err)
			http.Error(w, "coba lagi", http.StatusServiceUnavailable) // the platform sends it again; the engine drops repeats
			return
		}
	}

	// Account disconnected or reconnected, e.g. from the WhatsApp Business app.
	changes, _ := channels.ParseWhatsAppAccountChanges(body)
	for _, c := range changes {
		if err := s.applyAccountChange(r.Context(), c); err != nil {
			log.Printf("meta webhook: status akun %s gagal disimpan: %v", c.WabaID, err)
			http.Error(w, "coba lagi", http.StatusServiceUnavailable) // Meta sends it again
			return
		}
	}

	// Delivery/read receipts (value.statuses[]) → message.status.
	statuses, err := channels.ParseWhatsAppStatuses(body)
	if err == nil {
		for i := range statuses {
			if _, err := s.Bus.PublishStatus(r.Context(), &statuses[i]); err != nil {
				log.Printf("publish status gagal: %v", err)
			}
		}
	}
	w.WriteHeader(http.StatusOK)
}

func (s *Server) applyAccountChange(ctx context.Context, c channels.WAAccountChange) error {
	if s.Status == nil {
		return nil
	}
	ids, err := s.Resolver.ChannelsByWaba(ctx, c.WabaID)
	if err != nil {
		return err
	}
	for _, id := range ids {
		log.Printf("channel %s: %s (%s)", id, c.Status, c.Reason)
		if err := s.Status.SetChannelStatus(ctx, id, c.Status, c.Reason); err != nil {
			return err
		}
	}
	return nil
}

// --- Meta Messenger (Facebook + Instagram) ---

// handleMessenger menerima webhook Messenger/Instagram. GET = verify challenge,
// POST = verify HMAC → parse → resolve channel by (type, page/ig id) → publish inbound.
// Channel type ditentukan dari payload (object page/instagram), bukan dari path.
func (s *Server) handleMessenger(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet {
		q := r.URL.Query()
		challenge, ok := channels.VerifyChallenge(
			s.MetaVerifyTok, q.Get("hub.mode"), q.Get("hub.verify_token"), q.Get("hub.challenge"),
		)
		if !ok {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		_, _ = w.Write([]byte(challenge))
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		http.Error(w, "bad body", http.StatusBadRequest)
		return
	}
	if !channels.VerifySignature(s.MetaAppSecret, body, r.Header.Get("X-Hub-Signature-256")) {
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}

	parsed, err := channels.ParseMessenger(body)
	if err != nil {
		// Signed by Meta but unreadable: acknowledge anyway. Error replies make Meta
		// retry and, if they keep failing, disable the app's webhook subscription.
		log.Printf("messenger webhook: payload tidak terbaca, diabaikan: %v", err)
		w.WriteHeader(http.StatusOK)
		return
	}
	for _, p := range parsed {
		cid, info, err := s.Resolver.LookupByExternal(r.Context(), p.Inbound.ChannelType, p.ExternalID)
		if err != nil {
			log.Printf("messenger webhook: %v", err)
			continue
		}
		s.Media.Attach(r.Context(), cid, info.Credentials.String("access_token"), &p)
		inb := p.Inbound
		// DM webhooks carry only the sender id; comments already include a name.
		if inb.From.Name == nil {
			name := s.Profiles.Name(r.Context(), inb.ChannelType, info.Credentials.String("page_id"), inb.From.ExternalId, info.Credentials.String("access_token"))
			if name != "" {
				inb.From.Name = &name
			}
		}
		inb.ChannelId = cid
		inb.EventId = newEventID()
		inb.DedupKey = cid + ":" + inb.ProviderMessageId
		if _, err := s.Bus.PublishInbound(r.Context(), &inb); err != nil {
			log.Printf("publish inbound gagal: %v", err)
			http.Error(w, "coba lagi", http.StatusServiceUnavailable) // the platform sends it again; the engine drops repeats
			return
		}
	}
	w.WriteHeader(http.StatusOK)
}

// --- Telegram (channel_id di path) ---

// telegramAttachment: which attachment a message has.
type telegramAttachment struct {
	Caption   string                  `json:"caption"`
	Photo     []channels.TelegramFile `json:"photo"` // same picture, smallest size first
	Video     *channels.TelegramFile  `json:"video"`
	VideoNote *channels.TelegramFile  `json:"video_note"`
	Voice     *channels.TelegramFile  `json:"voice"`
	Audio     *channels.TelegramFile  `json:"audio"`
	Document  *channels.TelegramFile  `json:"document"`
	Sticker   *struct {
		channels.TelegramFile
		IsAnimated bool `json:"is_animated"`
		IsVideo    bool `json:"is_video"`
	} `json:"sticker"`
	Contact  json.RawMessage `json:"contact"`
	Location *struct {
		Latitude  float64 `json:"latitude"`
		Longitude float64 `json:"longitude"`
	} `json:"location"`
}

// file returns the attachment to download; an empty FileID means there is none.
func (a telegramAttachment) file() channels.TelegramFile {
	var f channels.TelegramFile
	mime := "" // used when Telegram does not say
	switch {
	case len(a.Photo) > 0:
		f, mime = a.Photo[len(a.Photo)-1], "image/jpeg"
	case a.Video != nil:
		f, mime = *a.Video, "video/mp4"
	case a.VideoNote != nil:
		f, mime = *a.VideoNote, "video/mp4"
	case a.Voice != nil:
		f, mime = *a.Voice, "audio/ogg"
	case a.Audio != nil:
		f, mime = *a.Audio, "audio/mpeg"
	case a.Document != nil:
		f = *a.Document
	case a.Sticker != nil && !a.Sticker.IsAnimated && !a.Sticker.IsVideo:
		f, mime = a.Sticker.TelegramFile, "image/webp"
	}
	if f.MimeType == "" {
		f.MimeType = mime
	}
	return f
}

func (a telegramAttachment) placeholder() string {
	label := ""
	switch {
	case len(a.Photo) > 0:
		label = "📷 [Gambar]"
	case a.Video != nil, a.VideoNote != nil:
		label = "🎬 [Video]"
	case a.Voice != nil, a.Audio != nil:
		label = "🎤 [Pesan suara]"
	case a.Document != nil:
		label = "📄 [Dokumen]"
	case a.Sticker != nil:
		label = "[Stiker]"
	case a.Contact != nil:
		label = "👤 [Kontak dibagikan]"
	case a.Location != nil:
		label = fmt.Sprintf("📍 [Lokasi] https://maps.google.com/?q=%f,%f", a.Location.Latitude, a.Location.Longitude)
	default:
		return ""
	}
	return strings.TrimSpace(label + " " + a.Caption)
}

func (s *Server) handleTelegram(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	channelID := strings.TrimPrefix(r.URL.Path, "/webhooks/telegram/")
	if channelID == "" {
		http.Error(w, "channel_id wajib", http.StatusBadRequest)
		return
	}

	// This URL is public, so only accept a known Telegram channel and Telegram's
	// secret_token (X-Telegram-Bot-Api-Secret-Token). Without these checks anyone
	// with a channel id could inject fake messages into any channel (WA, FB, IG)
	// and trigger auto-replies to numbers of their choice. A Telegram channel with
	// no tg_secret (connected before secrets existed) must be reconnected.
	info, err := s.Resolver.Lookup(r.Context(), channelID)
	if err != nil || info.Type != contracts.ChannelTypeTelegram {
		http.Error(w, "channel tidak ditemukan", http.StatusNotFound)
		return
	}
	want := info.Credentials.String("tg_secret")
	got := r.Header.Get("X-Telegram-Bot-Api-Secret-Token")
	if want == "" || subtle.ConstantTimeCompare([]byte(got), []byte(want)) != 1 {
		http.Error(w, "invalid secret", http.StatusUnauthorized)
		return
	}

	var upd struct {
		Message struct {
			telegramAttachment
			MessageID int64 `json:"message_id"`
			From      struct {
				ID        int64  `json:"id"`
				FirstName string `json:"first_name"`
			} `json:"from"`
			Chat struct {
				ID   int64  `json:"id"`
				Type string `json:"type"`
			} `json:"chat"`
			Text string `json:"text"`
		} `json:"message"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&upd); err != nil {
		http.Error(w, "bad json", http.StatusBadRequest)
		return
	}
	// Only one-to-one chats are customers. In a group the bot would answer everyone,
	// and the whole group would show up as one contact.
	if upd.Message.Chat.Type != "private" {
		w.WriteHeader(http.StatusOK)
		return
	}
	if upd.Message.Text == "" {
		upd.Message.Text = upd.Message.placeholder()
	}
	if upd.Message.Text == "" { // service message (member joined, pinned, …)
		w.WriteHeader(http.StatusOK)
		return
	}

	chatID := fmt.Sprintf("%d", upd.Message.Chat.ID)
	pmID := fmt.Sprintf("%s:%d", chatID, upd.Message.MessageID) // message_id is only unique within a chat
	name := optStr(upd.Message.From.FirstName)
	body := upd.Message.Text
	inb := contracts.InboundMessage{
		ChannelId:         channelID,
		ChannelType:       contracts.ChannelTypeTelegram,
		EventId:           newEventID(),
		DedupKey:          channelID + ":" + pmID,
		ProviderMessageId: pmID,
		From:              contracts.Party{ExternalId: chatID, Name: name},
		Type:              contracts.InboundMessageTypeText,
		Body:              &body,
		Timestamp:         time.Now().UTC(),
	}
	s.Media.AttachTelegram(r.Context(), channelID, info.Credentials.String("bot_token"), upd.Message.Caption, upd.Message.file(), &inb)
	if _, err := s.Bus.PublishInbound(r.Context(), &inb); err != nil {
		log.Printf("publish inbound telegram gagal: %v", err)
		http.Error(w, "coba lagi", http.StatusServiceUnavailable) // the platform sends it again; the engine drops repeats
		return
	}
	w.WriteHeader(http.StatusOK)
}

// --- WA unofficial onboarding (whatsmeow QR pairing) ---

// handleChannelOps: GET/POST /channels/{id}/connect-unofficial → SSE stream QR.
// Event SSE: `qr` (kode QR), `paired` (device JID — web simpan ke channel), `error`.
func (s *Server) handleChannelOps(w http.ResponseWriter, r *http.Request) {
	rest := strings.TrimPrefix(r.URL.Path, "/channels/")
	parts := strings.SplitN(rest, "/", 2)
	if len(parts) != 2 || parts[0] == "" || parts[1] != "connect-unofficial" {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	channelID := parts[0]

	if s.WA == nil {
		http.Error(w, "whatsmeow nonaktif", http.StatusServiceUnavailable)
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming tidak didukung", http.StatusInternalServerError)
		return
	}

	info, err := s.Resolver.Lookup(r.Context(), channelID)
	if err != nil {
		http.Error(w, "channel tidak ditemukan", http.StatusNotFound)
		return
	}

	events, err := s.WA.PairDevice(r.Context(), channelID, info.TenantID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	for {
		select {
		case <-r.Context().Done():
			return
		case ev, open := <-events:
			if !open {
				return
			}
			switch {
			case ev.Err != nil:
				fmt.Fprintf(w, "event: error\ndata: %s\n\n", ev.Err.Error())
				flusher.Flush()
				return
			case ev.Done:
				fmt.Fprintf(w, "event: paired\ndata: %s\n\n", ev.JID)
				flusher.Flush()
				return
			case ev.QR != "":
				fmt.Fprintf(w, "event: qr\ndata: %s\n\n", ev.QR)
				flusher.Flush()
			}
		}
	}
}

func newEventID() string {
	return fmt.Sprintf("%d", time.Now().UnixNano())
}

func optStr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
