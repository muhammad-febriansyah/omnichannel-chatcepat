package worker

import (
	"context"
	"encoding/json"
	"log"
	"time"

	"github.com/chatcepat/gateway/internal/channels"
	"github.com/chatcepat/gateway/internal/contracts"
)

const typingTimeout = 10 * time.Second

func chatKey(channelID string, to contracts.Party) string { return channelID + "|" + to.ExternalId }

// RunTyping shows "typing…" for every message.typing signal until ctx ends.
func (w *Outbound) RunTyping(ctx context.Context) {
	sub := w.Bus.SubscribeTyping(ctx)
	defer sub.Close()
	msgs := sub.Channel()
	for {
		select {
		case <-ctx.Done():
			return
		case m, ok := <-msgs:
			if !ok {
				return
			}
			var sig contracts.TypingSignal
			if err := json.Unmarshal([]byte(m.Payload), &sig); err != nil {
				log.Printf("sinyal mengetik rusak: %v", err)
				continue
			}
			go w.showTyping(ctx, sig)
		}
	}
}

// showTyping is best effort. One call per chat at a time; a reply to that chat cancels
// it (see process), so the indicator does not come back after the message.
func (w *Outbound) showTyping(ctx context.Context, sig contracts.TypingSignal) {
	ctx, cancel := context.WithTimeout(ctx, typingTimeout)
	defer cancel()
	key := chatKey(sig.ChannelId, sig.To)
	if _, busy := w.typing.LoadOrStore(key, cancel); busy {
		return
	}
	defer w.typing.Delete(key)

	info, err := w.Store.Lookup(ctx, sig.ChannelId)
	if err != nil {
		return // the reply itself reports a channel problem
	}
	adapter, err := w.Registry.Get(info.Type)
	if err != nil {
		return
	}
	typer, ok := adapter.(channels.Typer)
	if !ok {
		return
	}
	if err := typer.Typing(ctx, sig, info.Credentials); err != nil && ctx.Err() == nil {
		log.Printf("indikator mengetik gagal (channel=%s): %v", sig.ChannelId, err)
	}
}

// stopTyping cancels a typing call still running for this chat.
func (w *Outbound) stopTyping(channelID string, to contracts.Party) {
	if cancel, ok := w.typing.Load(chatKey(channelID, to)); ok {
		cancel.(context.CancelFunc)()
	}
}
