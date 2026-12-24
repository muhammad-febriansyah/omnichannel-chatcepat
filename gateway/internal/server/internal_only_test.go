package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestInternalEndpointsNeedServiceToken(t *testing.T) {
	for _, c := range []struct {
		server, sent string
		want         int
	}{{"tok", "", 401}, {"tok", "no", 401}, {"", "", 401}, {"tok", "tok", http.StatusServiceUnavailable}} { // 503 = reached the handler, WA is off
		req := httptest.NewRequest(http.MethodGet, "/channels/x/connect-unofficial", nil)
		req.Header.Set("X-Service-Token", c.sent)
		rec := httptest.NewRecorder()
		(&Server{ServiceToken: c.server}).Routes().ServeHTTP(rec, req)
		if rec.Code != c.want {
			t.Errorf("server=%q sent=%q: %d, want %d", c.server, c.sent, rec.Code, c.want)
		}
	}
}
