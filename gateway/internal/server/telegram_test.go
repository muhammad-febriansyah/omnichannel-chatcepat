package server

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/chatcepat/gateway/internal/channels"
	"github.com/chatcepat/gateway/internal/contracts"
)

type fakeResolver map[string]channels.ChannelInfo

func (f fakeResolver) Lookup(_ context.Context, id string) (channels.ChannelInfo, error) {
	info, ok := f[id]
	if !ok {
		return channels.ChannelInfo{}, errors.New("not found")
	}
	return info, nil
}

func (f fakeResolver) LookupByExternal(context.Context, contracts.ChannelType, string) (string, channels.ChannelInfo, error) {
	return "", channels.ChannelInfo{}, errors.New("not used")
}

func (f fakeResolver) ChannelsByWaba(context.Context, string) ([]string, error) { return nil, nil }

// The Telegram webhook is public: it must refuse anything that is not a Telegram
// channel carrying the right secret, before a message reaches the bus.
func TestTelegramWebhookRejectsForgedRequests(t *testing.T) {
	s := &Server{Resolver: fakeResolver{
		"wa-1":        {Type: contracts.ChannelTypeWaOfficial, Credentials: channels.Credentials{}},
		"tg-nosecret": {Type: contracts.ChannelTypeTelegram, Credentials: channels.Credentials{}},
		"tg-1":        {Type: contracts.ChannelTypeTelegram, Credentials: channels.Credentials{"tg_secret": "s3cret"}},
	}}
	body := `{"message":{"message_id":1,"from":{"id":6281234567890,"first_name":"x"},"chat":{"id":6281234567890},"text":"hi"}}`

	cases := []struct {
		name, channel, secret string
		want                  int
	}{
		{"unknown channel", "nope", "s3cret", http.StatusNotFound},
		{"non-telegram channel", "wa-1", "", http.StatusNotFound},
		{"telegram without stored secret", "tg-nosecret", "", http.StatusUnauthorized},
		{"wrong secret", "tg-1", "guess", http.StatusUnauthorized},
		{"missing secret", "tg-1", "", http.StatusUnauthorized},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/webhooks/telegram/"+c.channel, strings.NewReader(body))
			if c.secret != "" {
				req.Header.Set("X-Telegram-Bot-Api-Secret-Token", c.secret)
			}
			rec := httptest.NewRecorder()
			s.handleTelegram(rec, req)
			if rec.Code != c.want {
				t.Fatalf("status = %d, want %d", rec.Code, c.want)
			}
		})
	}
}

func TestTelegramPlaceholder(t *testing.T) {
	for in, want := range map[string]string{
		`{"photo":[{"file_id":"x"}],"caption":"bukti transfer"}`: "📷 [Gambar] bukti transfer",
		`{"voice":{"file_id":"x"}}`:                              "🎤 [Pesan suara]",
		`{"new_chat_members":[]}`:                                "",
	} {
		var a telegramAttachment
		if err := json.Unmarshal([]byte(in), &a); err != nil {
			t.Fatal(err)
		}
		if got := a.placeholder(); got != want {
			t.Errorf("%s: %q, want %q", in, got, want)
		}
	}
}

// Group messages are acknowledged but never published (Bus is nil here, so publishing panics).
func TestTelegramIgnoresGroups(t *testing.T) {
	s := &Server{Resolver: fakeResolver{
		"tg-1": {Type: contracts.ChannelTypeTelegram, Credentials: channels.Credentials{"tg_secret": "s3cret"}},
	}}
	body := `{"message":{"message_id":1,"from":{"id":5,"first_name":"x"},"chat":{"id":-100,"type":"supergroup"},"text":"hi"}}`
	req := httptest.NewRequest(http.MethodPost, "/webhooks/telegram/tg-1", strings.NewReader(body))
	req.Header.Set("X-Telegram-Bot-Api-Secret-Token", "s3cret")
	rec := httptest.NewRecorder()
	s.handleTelegram(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
}

func TestTelegramFile(t *testing.T) {
	for in, want := range map[string]channels.TelegramFile{
		`{"photo":[{"file_id":"kecil"},{"file_id":"besar"}]}`:                            {FileID: "besar", MimeType: "image/jpeg"},
		`{"document":{"file_id":"d","mime_type":"application/pdf","file_name":"a.pdf"}}`: {FileID: "d", MimeType: "application/pdf", FileName: "a.pdf"},
		`{"sticker":{"file_id":"s"}}`:                                                    {FileID: "s", MimeType: "image/webp"},
		`{"sticker":{"file_id":"s","is_animated":true}}`:                                 {},
		`{"location":{"latitude":1,"longitude":2}}`:                                      {},
	} {
		var a telegramAttachment
		if err := json.Unmarshal([]byte(in), &a); err != nil {
			t.Fatal(err)
		}
		if got := a.file(); got != want {
			t.Errorf("%s: %+v, want %+v", in, got, want)
		}
	}
}
