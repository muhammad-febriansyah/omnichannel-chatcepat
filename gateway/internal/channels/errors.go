package channels

import (
	"errors"
	"net"
	"net/http"
	"net/url"
)

// TransientError menandai kegagalan kirim yang aman di-retry: pesan PASTI belum
// terkirim (gagal tersambung, atau ditolak karena batas laju). Timeout dan 5xx tidak
// termasuk: pesan bisa saja sudah terkirim, retry = pelanggan menerima dua kali. Worker outbound retry hanya
// bila IsTransient(err) true. Adapter yang TIDAK aman di-retry (mis. whatsmeow,
// rawan dobel-kirim/banned) cukup kembalikan error biasa → tak pernah di-retry.
type TransientError struct{ Err error }

func (e *TransientError) Error() string { return e.Err.Error() }
func (e *TransientError) Unwrap() error { return e.Err }

// Transient membungkus err sebagai transient (retryable). nil → nil.
func Transient(err error) error {
	if err == nil {
		return nil
	}
	return &TransientError{Err: err}
}

// IsTransient true bila err (atau yang dibungkusnya) adalah TransientError.
func IsTransient(err error) bool {
	var t *TransientError
	return errors.As(err, &t)
}

// sendError cleans up an http.Client error. It drops the URL, which can carry a secret
// (Telegram puts the bot token in the path), and marks failed connections retryable.
func sendError(err error) error {
	var ue *url.Error
	if errors.As(err, &ue) {
		err = ue.Err
	}
	var op *net.OpError
	if errors.As(err, &op) && op.Op == "dial" {
		return Transient(err)
	}
	return err
}

// Meta error codes for "too many messages right now": app, page, WABA, phone number
// and per-recipient limits.
var metaRateCodes = map[int]bool{4: true, 32: true, 613: true, 80007: true, 130429: true, 131056: true}

// rejected marks a provider refusal retryable when it is a rate limit.
func rejected(err error, status, code int) error {
	if status == http.StatusTooManyRequests || metaRateCodes[code] {
		return Transient(err)
	}
	return err
}
