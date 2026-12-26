package channels

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/chatcepat/gateway/internal/contracts"
)

// PostPublisher publishes posts to a Facebook Page or an Instagram professional account.
type PostPublisher struct {
	HTTP *http.Client
	Base string        // Graph API root (tests point it elsewhere)
	Wait time.Duration // pause between checks while Instagram prepares a picture
}

func NewPostPublisher() *PostPublisher {
	return &PostPublisher{HTTP: &http.Client{Timeout: 60 * time.Second}, Base: graphBase, Wait: 2 * time.Second}
}

type PublishedPost struct {
	ID        string `json:"id"`
	Permalink string `json:"permalink"`
}

// UncertainError: the final publish call got no usable answer, so the post may be live.
// The caller must not send it again on its own.
type UncertainError struct{ Err error }

func (e *UncertainError) Error() string { return e.Err.Error() }
func (e *UncertainError) Unwrap() error { return e.Err }

// graphRejection is an answer from Meta that says no.
type graphRejection struct {
	code    int
	message string
}

func (e *graphRejection) Error() string {
	switch e.code {
	case 10, 200:
		return "Akun ini belum memberi izin posting. Hubungkan ulang akun di menu Channel."
	case 190:
		return "Login akun sudah tidak berlaku. Hubungkan ulang akun di menu Channel."
	}
	return e.message
}

const maxPostImages = 10

// Publish posts caption + pictures (public URLs, fetched by Meta).
func (p *PostPublisher) Publish(ctx context.Context, info ChannelInfo, caption string, images []string) (PublishedPost, error) {
	account, token := info.ExternalID, info.Credentials.String("access_token")
	if page := info.Credentials.String("page_id"); info.Type == contracts.ChannelTypeFacebook && page != "" {
		account = page
	}
	if account == "" || token == "" {
		return PublishedPost{}, errors.New("Akun belum terhubung dengan benar. Hubungkan ulang akun di menu Channel.")
	}
	if len(images) > maxPostImages {
		return PublishedPost{}, fmt.Errorf("Maksimal %d foto per postingan", maxPostImages)
	}
	switch info.Type {
	case contracts.ChannelTypeFacebook:
		return p.facebook(ctx, account, token, caption, images)
	case contracts.ChannelTypeInstagram:
		return p.instagram(ctx, account, token, caption, images)
	}
	return PublishedPost{}, errors.New("Posting hanya untuk Facebook dan Instagram")
}

func (p *PostPublisher) facebook(ctx context.Context, page, token, caption string, images []string) (PublishedPost, error) {
	body := map[string]any{"message": caption}
	if len(images) > 0 {
		// Uploaded unpublished first, so nothing is visible until the post itself.
		media := make([]map[string]string, 0, len(images))
		for _, u := range images {
			out, err := p.call(ctx, http.MethodPost, page+"/photos", token, map[string]any{"url": u, "published": false})
			if err != nil {
				return PublishedPost{}, err
			}
			media = append(media, map[string]string{"media_fbid": out.ID})
		}
		body["attached_media"] = media
	}
	return p.publish(ctx, page+"/feed", token, body, "permalink_url")
}

func (p *PostPublisher) instagram(ctx context.Context, account, token, caption string, images []string) (PublishedPost, error) {
	if len(images) == 0 {
		return PublishedPost{}, errors.New("Instagram butuh minimal 1 foto")
	}
	container := func(body map[string]any) (string, error) {
		out, err := p.call(ctx, http.MethodPost, account+"/media", token, body)
		if err != nil {
			return "", err
		}
		return out.ID, p.ready(ctx, out.ID, token)
	}
	var id string
	var err error
	if len(images) == 1 {
		id, err = container(map[string]any{"image_url": images[0], "caption": caption})
	} else {
		children := make([]string, 0, len(images))
		for _, u := range images {
			child, err := container(map[string]any{"image_url": u, "is_carousel_item": true})
			if err != nil {
				return PublishedPost{}, err
			}
			children = append(children, child)
		}
		id, err = container(map[string]any{"media_type": "CAROUSEL", "children": children, "caption": caption})
	}
	if err != nil {
		return PublishedPost{}, err
	}
	return p.publish(ctx, account+"/media_publish", token, map[string]any{"creation_id": id}, "permalink")
}

// ready waits until Instagram has fetched and processed a picture.
func (p *PostPublisher) ready(ctx context.Context, id, token string) error {
	for range 30 {
		out, err := p.call(ctx, http.MethodGet, id+"?fields=status_code,status", token, nil)
		if err != nil {
			return err
		}
		switch out.StatusCode {
		case "FINISHED":
			return nil
		case "ERROR", "EXPIRED":
			return fmt.Errorf("Instagram menolak foto: %s", out.Status)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(p.Wait):
		}
	}
	return errors.New("Instagram terlalu lama memproses foto. Coba lagi.")
}

// publish makes the one call that puts the post live, then looks up its link.
func (p *PostPublisher) publish(ctx context.Context, path, token string, body map[string]any, linkField string) (PublishedPost, error) {
	out, err := p.call(ctx, http.MethodPost, path, token, body)
	if err != nil {
		var no *graphRejection
		if errors.As(err, &no) || IsTransient(err) { // refused, or never sent
			return PublishedPost{}, err
		}
		return PublishedPost{}, &UncertainError{Err: err}
	}
	post := PublishedPost{ID: out.ID}
	if link, err := p.call(ctx, http.MethodGet, out.ID+"?fields="+linkField, token, nil); err == nil {
		post.Permalink = link.Permalink + link.PermalinkURL
	}
	return post, nil
}

type graphOut struct {
	ID           string `json:"id"`
	StatusCode   string `json:"status_code"`
	Status       string `json:"status"`
	Permalink    string `json:"permalink"`
	PermalinkURL string `json:"permalink_url"`
	Error        *struct {
		Message string `json:"message"`
		UserMsg string `json:"error_user_msg"`
		Code    int    `json:"code"`
	} `json:"error"`
}

func (p *PostPublisher) call(ctx context.Context, method, path, token string, body map[string]any) (graphOut, error) {
	var out graphOut
	raw, err := json.Marshal(body)
	if err != nil {
		return out, err
	}
	req, err := http.NewRequestWithContext(ctx, method, p.Base+"/"+path, bytes.NewReader(raw))
	if err != nil {
		return out, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	resp, err := p.HTTP.Do(req)
	if err != nil {
		return out, sendError(err)
	}
	defer resp.Body.Close()
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return out, fmt.Errorf("jawaban Meta tidak terbaca (%d): %w", resp.StatusCode, err)
	}
	if out.Error != nil {
		// 1 and 2 mean "something went wrong on our side": the call may have gone through.
		if out.Error.Code == 1 || out.Error.Code == 2 {
			return out, fmt.Errorf("Meta sedang bermasalah: %s", out.Error.Message)
		}
		msg := out.Error.UserMsg
		if msg == "" {
			msg = out.Error.Message
		}
		return out, &graphRejection{code: out.Error.Code, message: msg}
	}
	if resp.StatusCode >= 300 || (method == http.MethodPost && out.ID == "") {
		return out, fmt.Errorf("jawaban Meta tidak lengkap (%d)", resp.StatusCode)
	}
	return out, nil
}
