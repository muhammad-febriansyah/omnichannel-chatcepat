package server

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"github.com/chatcepat/gateway/internal/channels"
)

// handlePublishPost: POST /posts/publish (engine post worker). 200 {id, permalink}, or
// {error, uncertain}: uncertain = the post may be live, so it must not be sent again.
func (s *Server) handlePublishPost(w http.ResponseWriter, r *http.Request) {
	reply := func(status int, body any) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(body)
	}
	fail := func(status int, msg string, uncertain bool) {
		reply(status, map[string]any{"error": msg, "uncertain": uncertain})
	}
	if r.Method != http.MethodPost || s.Posts == nil {
		fail(http.StatusNotFound, "not found", false)
		return
	}
	var in struct {
		ChannelID string   `json:"channel_id"`
		TenantID  string   `json:"tenant_id"`
		Caption   string   `json:"caption"`
		ImageURLs []string `json:"image_urls"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&in); err != nil {
		fail(http.StatusBadRequest, "permintaan tidak valid", false)
		return
	}
	info, err := s.Resolver.Lookup(r.Context(), in.ChannelID)
	if err != nil || info.TenantID != in.TenantID {
		fail(http.StatusNotFound, "Akun tidak ditemukan", false)
		return
	}
	post, err := s.Posts.Publish(r.Context(), info, in.Caption, in.ImageURLs)
	if err != nil {
		log.Printf("publish post channel=%s: %v", in.ChannelID, err)
		var maybe *channels.UncertainError
		fail(http.StatusUnprocessableEntity, err.Error(), errors.As(err, &maybe))
		return
	}
	reply(http.StatusOK, post)
}
