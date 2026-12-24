package channels

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/chatcepat/gateway/internal/contracts"
)

type fakeSink struct{ mime, name string }

func (f *fakeSink) SaveInboundMedia(_ context.Context, _ string, _ []byte, mime, name string) (string, error) {
	f.mime, f.name = mime, name
	return "/uploads/t/chat/x", nil
}

func TestMetaMediaAttach(t *testing.T) {
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer tok" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if r.URL.Path == "/m1" {
			_, _ = w.Write([]byte(`{"url":"` + srv.URL + `/file"}`))
			return
		}
		_, _ = w.Write([]byte("data"))
	}))
	defer srv.Close()

	parse := func() ParsedInbound {
		got, err := ParseWhatsAppCloud([]byte(`{"entry":[{"changes":[{"value":{"messages":[
			{"from":"628","id":"w1","timestamp":"1","type":"document","document":{"id":"m1","mime_type":"application/pdf","filename":"nota.pdf","caption":"ini nota"}}]}}]}]}`))
		if err != nil || len(got) != 1 {
			t.Fatalf("parse: %v %d", err, len(got))
		}
		return got[0]
	}

	sink := &fakeSink{}
	m := NewMetaMedia(sink)
	m.base = srv.URL
	p := parse()
	m.Attach(context.Background(), "ch", "tok", &p)
	media, ok := p.Inbound.Media.(*contracts.Media)
	if !ok || media.Url != "/uploads/t/chat/x" || *p.Inbound.Body != "ini nota" || p.Inbound.Type != contracts.InboundMessageTypeFile || sink.name != "nota.pdf" {
		t.Fatalf("attachment not stored: %+v %+v", p.Inbound, sink)
	}

	// A failed download keeps the readable placeholder.
	p = parse()
	m.Attach(context.Background(), "ch", "wrong", &p)
	if p.Inbound.Media != nil || !strings.Contains(*p.Inbound.Body, "nota.pdf") {
		t.Fatalf("placeholder lost: %+v", p.Inbound)
	}
}

func TestParseMessengerAttachmentIsNotDropped(t *testing.T) {
	got, err := ParseMessenger([]byte(`{"object":"page","entry":[{"id":"P","messaging":[
		{"sender":{"id":"U"},"message":{"mid":"m1","attachments":[{"type":"image","payload":{"url":"https://cdn/x"}}]}},
		{"sender":{"id":"U"},"delivery":{"mids":["m0"]}}]}]}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || *got[0].Inbound.Body != "📷 [Gambar]" || got[0].media == nil {
		t.Fatalf("want one placeholder message with media, got %+v", got)
	}
}

func TestSendErrorHidesURLAndRetriesOnlyDialFailures(t *testing.T) {
	req, _ := http.NewRequest(http.MethodGet, "http://127.0.0.1:1/botSECRET/sendMessage", nil)
	_, err := http.DefaultClient.Do(req)
	err = sendError(err)
	if strings.Contains(err.Error(), "SECRET") || !IsTransient(err) {
		t.Fatalf("dial error: %v transient=%v", err, IsTransient(err))
	}
	if IsTransient(sendError(context.DeadlineExceeded)) {
		t.Fatal("a timeout may have been delivered, never retry it")
	}
	base := errors.New("x")
	if !IsTransient(rejected(base, 400, 130429)) || !IsTransient(rejected(base, 429, 0)) || IsTransient(rejected(base, 500, 1)) {
		t.Fatal("only rate limits are retryable")
	}
}

func TestFetchMediaBlocksInternalAddresses(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("secret")) }))
	defer srv.Close()
	if _, err := fetchMedia(context.Background(), srv.URL+"/x"); err == nil {
		t.Fatal("a local address must be refused")
	}
	t.Setenv("APP_BASE_URL", srv.URL) // our own web app stays reachable
	if data, err := fetchMedia(context.Background(), srv.URL+"/x"); err != nil || string(data) != "secret" {
		t.Fatalf("own web app: %v", err)
	}
}
