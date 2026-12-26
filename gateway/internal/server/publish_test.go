package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/chatcepat/gateway/internal/channels"
	"github.com/chatcepat/gateway/internal/contracts"
)

func TestPublishPostRefusesStrangers(t *testing.T) {
	store := channels.NewMapChannelStore()
	store.Put("c1", "p1", channels.ChannelInfo{TenantID: "t1", Type: contracts.ChannelTypeFacebook})
	h := (&Server{Resolver: store, Posts: channels.NewPostPublisher(), ServiceToken: "s"}).Routes()
	send := func(token, tenant string) int {
		req := httptest.NewRequest(http.MethodPost, "/posts/publish", strings.NewReader(`{"channel_id":"c1","tenant_id":"`+tenant+`"}`))
		req.Header.Set("X-Service-Token", token)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		return w.Code
	}
	if got := send("", "t1"); got != http.StatusUnauthorized {
		t.Fatalf("no token = %d", got)
	}
	if got := send("s", "t2"); got != http.StatusNotFound {
		t.Fatalf("another tenant's channel = %d", got)
	}
	if got := send("s", "t1"); got != http.StatusUnprocessableEntity { // no Meta login on this channel
		t.Fatalf("own channel = %d", got)
	}
}
