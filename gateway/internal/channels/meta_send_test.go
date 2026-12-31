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

// A number shared by several Messaging accounts: Meta refuses with #10 until ours is named.
func TestWhatsAppCloudNamesMessagingAccountWhenRefused(t *testing.T) {
	const sent = `{"messages":[{"id":"wamid.out"}]}`
	const refused = `{"error":{"code":10,"message":"(#10) Viewer cannot access the provided Paid Message Account 2"}}`
	text := "halo"
	cmd := contracts.OutboundCommand{To: contracts.Party{ExternalId: "628"}, Type: contracts.OutboundCommandTypeText, Body: &text}

	for name, tc := range map[string]struct {
		waba    string
		first   string
		calls   int
		wantErr bool
	}{
		"accepted at once":      {"w1", sent, 1, false},
		"refused, then named":   {"w1", refused, 2, false},
		"refused, no account":   {"", refused, 1, true},
		"other error, no retry": {"w1", `{"error":{"code":131047,"message":"window closed"}}`, 1, true},
	} {
		t.Run(name, func(t *testing.T) {
			var accounts []any
			m := &MetaSender{http: &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
				var body map[string]any
				_ = json.NewDecoder(r.Body).Decode(&body)
				accounts = append(accounts, body["messaging_account_id"])
				resp, status := sent, 200
				if len(accounts) == 1 && tc.first != sent {
					resp, status = tc.first, 400
				}
				return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(resp)), Header: http.Header{}}, nil
			})}}
			id, err := m.Send(context.Background(), cmd, Credentials{"phone_number_id": "p1", "access_token": "tok", "waba_id": tc.waba})
			if (err != nil) != tc.wantErr || (err == nil && id != "wamid.out") {
				t.Fatalf("id=%q err=%v", id, err)
			}
			if len(accounts) != tc.calls || accounts[0] != nil || (tc.calls == 2 && accounts[1] != tc.waba) {
				t.Fatalf("messaging_account_id per call = %v", accounts)
			}
		})
	}
}
