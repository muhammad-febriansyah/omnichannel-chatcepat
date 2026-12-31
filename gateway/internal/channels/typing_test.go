package channels

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/chatcepat/gateway/internal/contracts"
)

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

var typingSignal = contracts.TypingSignal{ChannelId: "c1", To: contracts.Party{ExternalId: "77"}, MessageId: "wamid.1"}

func TestEveryAdapterShowsTyping(t *testing.T) {
	for _, a := range []Adapter{&Telegram{}, &MetaSender{}, &MessengerSender{}, &Whatsmeow{}} {
		if _, ok := a.(Typer); !ok {
			t.Errorf("%T does not implement Typer", a)
		}
	}
}

func TestWhatsAppCloudTyping(t *testing.T) {
	status, path := 200, ""
	var body map[string]any
	m := &MetaSender{http: &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
		path = r.URL.Path
		_ = json.NewDecoder(r.Body).Decode(&body)
		return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(`{"success":true}`)), Header: http.Header{}}, nil
	})}}
	creds := Credentials{"phone_number_id": "p1", "access_token": "tok"}
	if err := m.Typing(context.Background(), typingSignal, creds); err != nil {
		t.Fatal(err)
	}
	indicator, _ := body["typing_indicator"].(map[string]any)
	if !strings.HasSuffix(path, "/p1/messages") || body["status"] != "read" || body["message_id"] != "wamid.1" || indicator["type"] != "text" {
		t.Fatalf("path=%s body=%v", path, body)
	}
	status = 400
	if m.Typing(context.Background(), typingSignal, creds) == nil {
		t.Fatal("a rejected indicator must be reported")
	}
}

// Same refusal as for messages: the indicator must name our Messaging account too.
func TestWhatsAppCloudTypingNamesMessagingAccountWhenRefused(t *testing.T) {
	var accounts []any
	m := &MetaSender{http: &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		accounts = append(accounts, body["messaging_account_id"])
		status, resp := 400, `{"error":{"code":10,"message":"refused"}}`
		if body["messaging_account_id"] == "w1" {
			status, resp = 200, `{"success":true}`
		}
		return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(resp)), Header: http.Header{}}, nil
	})}}
	err := m.Typing(context.Background(), typingSignal, Credentials{"phone_number_id": "p1", "access_token": "tok", "waba_id": "w1"})
	if err != nil || len(accounts) != 2 || accounts[0] != nil {
		t.Fatalf("err=%v accounts=%v", err, accounts)
	}
}

func TestMessengerTyping(t *testing.T) {
	m, rec, pauses := newTestMessenger(t, contracts.ChannelTypeInstagram)
	if err := m.Typing(context.Background(), typingSignal, testCreds); err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(rec.calls, ","); got != "sender_action:mark_seen,sender_action:typing_on" || len(*pauses) != 0 {
		t.Fatalf("calls=%s pauses=%v", got, *pauses)
	}
}

func TestTelegramTyping(t *testing.T) {
	calls := fakeTelegram(t, 0)
	if err := NewTelegram().Typing(context.Background(), typingSignal, Credentials{"bot_token": "TOK"}); err != nil {
		t.Fatal(err)
	}
	if len(*calls) != 1 || (*calls)[0].method != "sendChatAction" || (*calls)[0].fields["chat_id"] != "77" {
		t.Fatalf("calls=%+v", *calls)
	}
}
