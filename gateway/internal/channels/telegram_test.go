package channels

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/chatcepat/gateway/internal/contracts"
)

type tgCall struct {
	method, fileName, fileBody string
	fields                     map[string]string
}

// fakeTelegram records Bot API calls; failAt (1-based) answers that call with a 429.
func fakeTelegram(t *testing.T, failAt int) *[]tgCall {
	t.Helper()
	calls := &[]tgCall{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/files/harga.xlsx":
			_, _ = w.Write([]byte("isi-excel"))
			return
		case strings.HasSuffix(r.URL.Path, "/getFile"):
			_, _ = w.Write([]byte(`{"ok":true,"result":{"file_path":"photos/a b.jpg"}}`))
			return
		case strings.HasPrefix(r.URL.Path, "/file/botTOK/"):
			w.Header().Set("Content-Type", "application/octet-stream")
			_, _ = w.Write([]byte("foto"))
			return
		}
		c := tgCall{method: r.URL.Path[strings.LastIndex(r.URL.Path, "/")+1:], fields: map[string]string{}}
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Error(err)
		}
		for k, v := range r.MultipartForm.Value {
			c.fields[k] = v[0]
		}
		if fh := r.MultipartForm.File["document"]; len(fh) > 0 {
			f, _ := fh[0].Open()
			b, _ := io.ReadAll(f)
			c.fileName, c.fileBody = fh[0].Filename, string(b)
		}
		*calls = append(*calls, c)
		if len(*calls) == failAt {
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"ok":false,"description":"Too Many Requests"}`))
			return
		}
		if c.method == "sendChatAction" {
			_, _ = w.Write([]byte(`{"ok":true,"result":true}`))
			return
		}
		_, _ = w.Write([]byte(`{"ok":true,"result":{"message_id":7}}`))
	}))
	old := telegramBase
	telegramBase = srv.URL
	t.Cleanup(func() { telegramBase = old; srv.Close() })
	t.Setenv("APP_BASE_URL", srv.URL) // our own files may be on a private address
	t.Setenv("WEB_INTERNAL_URL", "")
	return calls
}

func tgCmd(body string) contracts.OutboundCommand {
	return contracts.OutboundCommand{To: contracts.Party{ExternalId: "55"}, Body: &body}
}

var tgCreds = Credentials{"bot_token": "TOK"}

func TestTelegramSplitsLongText(t *testing.T) {
	calls := fakeTelegram(t, 0)
	id, err := NewTelegram().Send(context.Background(), tgCmd(strings.Repeat("kata ", 1000)), tgCreds)
	if err != nil || id != "tg:55:7" {
		t.Fatalf("id=%q err=%v", id, err)
	}
	if len(*calls) != 2 {
		t.Fatalf("calls = %d, want 2", len(*calls))
	}
	for _, c := range *calls {
		if n := len(c.fields["text"]); n == 0 || n > telegramTextMax || !strings.HasSuffix(c.fields["text"], "kata") {
			t.Errorf("bad part, length %d", n)
		}
	}
	// Emoji count as two units.
	if got := splitText(strings.Repeat("😀", 5), 4); len(got) != 3 || got[0] != "😀😀" {
		t.Errorf("emoji split = %q", got)
	}
}

// After the first part arrived, a rate limit must not trigger a resend of everything.
func TestTelegramPartialSendIsNotRetried(t *testing.T) {
	long := strings.Repeat("kata ", 1000)
	fakeTelegram(t, 1)
	if _, err := NewTelegram().Send(context.Background(), tgCmd(long), tgCreds); !IsTransient(err) {
		t.Errorf("first part refused: want retryable, got %v", err)
	}
	fakeTelegram(t, 2)
	if _, err := NewTelegram().Send(context.Background(), tgCmd(long), tgCreds); err == nil || IsTransient(err) {
		t.Errorf("second part refused: want final error, got %v", err)
	}
}

func TestTelegramMedia(t *testing.T) {
	calls := fakeTelegram(t, 0)
	name := "Daftar Harga.xlsx"
	cmd := tgCmd("ini daftarnya")
	cmd.Type = contracts.OutboundCommandTypeMedia
	cmd.Media = &contracts.Media{Url: telegramBase + "/files/harga.xlsx", Mime: "application/vnd.ms-excel", Filename: &name}
	if _, err := NewTelegram().Send(context.Background(), cmd, tgCreds); err != nil {
		t.Fatal(err)
	}
	if c := (*calls)[0]; c.method != "sendDocument" || c.fileName != name || c.fileBody != "isi-excel" || c.fields["caption"] != "ini daftarnya" {
		t.Errorf("document call = %+v", c)
	}

	// A caption over the limit follows as a text message.
	*calls = nil
	cmd = tgCmd(strings.Repeat("a", 1500))
	cmd.Media = &contracts.Media{Url: "https://x.test/a.jpg", Mime: "image/jpeg"}
	if _, err := NewTelegram().Send(context.Background(), cmd, tgCreds); err != nil {
		t.Fatal(err)
	}
	if len(*calls) != 2 || (*calls)[0].fields["photo"] != "https://x.test/a.jpg" || (*calls)[0].fields["caption"] != "" || len((*calls)[1].fields["text"]) != 1500 {
		t.Errorf("long caption calls = %+v", *calls)
	}
}

func TestTelegramButtonsAndTyping(t *testing.T) {
	calls := fakeTelegram(t, 0)
	old := humanPause
	humanPause = func(context.Context, time.Duration) bool { return true }
	t.Cleanup(func() { humanPause = old })

	yes := true
	cmd := tgCmd("Pilih menu")
	cmd.Humanize = &yes
	cmd.Buttons = &contracts.OutboundCommandButtons{{Id: "1", Title: "Harga"}, {Id: "2", Title: "Lokasi"}}
	if _, err := NewTelegram().Send(context.Background(), cmd, tgCreds); err != nil {
		t.Fatal(err)
	}
	if len(*calls) != 2 || (*calls)[0].method != "sendChatAction" || (*calls)[0].fields["action"] != "typing" {
		t.Fatalf("calls = %+v", *calls)
	}
	if got := (*calls)[1].fields["reply_markup"]; !strings.Contains(got, `"keyboard":[[{"text":"Harga"}],[{"text":"Lokasi"}]]`) {
		t.Errorf("reply_markup = %s", got)
	}
}

type tgSink struct{ data, mime string }

func (f *tgSink) SaveInboundMedia(_ context.Context, _ string, data []byte, mime, _ string) (string, error) {
	f.data, f.mime = string(data), mime
	return "/uploads/t/chat/a.jpg", nil
}

func TestAttachTelegram(t *testing.T) {
	fakeTelegram(t, 0)
	sink := &tgSink{}
	placeholder := "📷 [Gambar] bukti"
	inb := contracts.InboundMessage{Type: contracts.InboundMessageTypeText, Body: &placeholder}
	NewMetaMedia(sink).AttachTelegram(context.Background(), "ch", "TOK", "bukti", TelegramFile{FileID: "f1", MimeType: "image/jpeg"}, &inb)
	if sink.data != "foto" || sink.mime != "image/jpeg" {
		t.Fatalf("stored %+v", sink)
	}
	if inb.Type != contracts.InboundMessageTypeImage || inb.Body == nil || *inb.Body != "bukti" || inb.Media == nil {
		t.Errorf("inbound = %+v", inb)
	}
}
