package channels

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/chatcepat/gateway/internal/contracts"
)

// fakeGraph answers like Meta and records "METHOD path body".
func fakeGraph(t *testing.T, answer func(call string) string) (*PostPublisher, *[]string) {
	t.Helper()
	var calls []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer tok" {
			t.Errorf("token missing on %s", r.URL)
		}
		raw, _ := io.ReadAll(r.Body)
		call := r.Method + " " + r.URL.RequestURI() + " " + string(raw)
		calls = append(calls, call)
		body := answer(call)
		if body == "DROP" {
			conn, _, _ := w.(http.Hijacker).Hijack()
			_ = conn.Close()
			return
		}
		if strings.Contains(body, `"error"`) {
			w.WriteHeader(http.StatusBadRequest)
		}
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)
	return &PostPublisher{HTTP: srv.Client(), Base: srv.URL, Wait: time.Millisecond}, &calls
}

func account(kind contracts.ChannelType) ChannelInfo {
	return ChannelInfo{Type: kind, ExternalID: "acc", Credentials: Credentials{"access_token": "tok", "page_id": "page"}}
}

func TestFacebookPostUploadsPhotosHiddenFirst(t *testing.T) {
	p, calls := fakeGraph(t, func(c string) string {
		switch {
		case strings.Contains(c, "/photos"):
			return `{"id":"ph"}`
		case strings.HasPrefix(c, "GET"):
			return `{"id":"page_1","permalink_url":"https://fb/1"}`
		}
		return `{"id":"page_1"}`
	})
	got, err := p.Publish(context.Background(), account(contracts.ChannelTypeFacebook), "halo", []string{"https://x/1.jpg", "https://x/2.jpg"})
	if err != nil || got.ID != "page_1" || got.Permalink != "https://fb/1" {
		t.Fatalf("got %+v, %v", got, err)
	}
	if len(*calls) != 4 || !strings.Contains((*calls)[0], `"published":false`) || !strings.HasPrefix((*calls)[2], "POST /page/feed") {
		t.Fatalf("calls = %v", *calls)
	}
}

func TestInstagramCarouselWaitsForPictures(t *testing.T) {
	checks := 0
	p, calls := fakeGraph(t, func(c string) string {
		switch {
		case strings.Contains(c, "status_code"):
			if checks++; checks == 1 {
				return `{"id":"c","status_code":"IN_PROGRESS"}`
			}
			return `{"id":"c","status_code":"FINISHED"}`
		case strings.Contains(c, "permalink"):
			return `{"id":"m1","permalink":"https://ig/1"}`
		case strings.Contains(c, "media_publish"):
			return `{"id":"m1"}`
		}
		return `{"id":"c"}`
	})
	got, err := p.Publish(context.Background(), account(contracts.ChannelTypeInstagram), "halo", []string{"https://x/1.jpg", "https://x/2.jpg"})
	if err != nil || got.ID != "m1" || got.Permalink != "https://ig/1" {
		t.Fatalf("got %+v, %v", got, err)
	}
	var carousel struct{ Children []string }
	for _, c := range *calls {
		if strings.Contains(c, "CAROUSEL") {
			_ = json.Unmarshal([]byte(c[strings.Index(c, "{"):]), &carousel)
		}
	}
	if len(carousel.Children) != 2 || !strings.HasPrefix((*calls)[0], "POST /acc/media") {
		t.Fatalf("calls = %v", *calls)
	}
}

func TestLostAnswerIsUncertainOnlyWhenItMayBeLive(t *testing.T) {
	publish := func(kind contracts.ChannelType, answer func(string) string) error {
		p, _ := fakeGraph(t, answer)
		_, err := p.Publish(context.Background(), account(kind), "halo", []string{"https://x/1.jpg"})
		if err == nil {
			t.Fatal("expected an error")
		}
		return err
	}
	var maybe *UncertainError
	lost := publish(contracts.ChannelTypeFacebook, func(c string) string {
		if strings.Contains(c, "/feed") {
			return "DROP"
		}
		return `{"id":"ph"}`
	})
	if !errors.As(lost, &maybe) {
		t.Fatalf("lost answer on the last call must be uncertain: %v", lost)
	}
	early := publish(contracts.ChannelTypeFacebook, func(string) string { return "DROP" })
	if errors.As(early, &maybe) {
		t.Fatal("a failed upload publishes nothing")
	}
	denied := publish(contracts.ChannelTypeInstagram, func(string) string { return `{"error":{"code":10,"message":"no permission"}}` })
	if errors.As(denied, &maybe) || !strings.Contains(denied.Error(), "izin posting") {
		t.Fatalf("denied = %v", denied)
	}
}

func TestInstagramNeedsAPhoto(t *testing.T) {
	p, calls := fakeGraph(t, func(string) string { return `{}` })
	if _, err := p.Publish(context.Background(), account(contracts.ChannelTypeInstagram), "halo", nil); err == nil || len(*calls) != 0 {
		t.Fatalf("err=%v calls=%v", err, *calls)
	}
}
