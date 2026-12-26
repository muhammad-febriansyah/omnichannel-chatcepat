package worker

import (
	"context"
	"testing"
	"time"

	"github.com/chatcepat/gateway/internal/bus"
	"github.com/chatcepat/gateway/internal/channels"
	"github.com/chatcepat/gateway/internal/contracts"
)

// typingAdapter keeps typing until it is cancelled.
type typingAdapter struct {
	*channels.Loopback
	started, stopped chan string
}

func (a *typingAdapter) Typing(ctx context.Context, sig contracts.TypingSignal, _ channels.Credentials) error {
	a.started <- sig.MessageId
	<-ctx.Done()
	a.stopped <- sig.MessageId
	return ctx.Err()
}

func typingWorker(b *bus.Bus) (*Outbound, *typingAdapter) {
	a := &typingAdapter{channels.NewLoopback(), make(chan string, 4), make(chan string, 4)}
	store := channels.NewMapChannelStore()
	store.Put("ch-typing", "", channels.ChannelInfo{TenantID: "t1", Type: contracts.ChannelTypeWaUnofficial, Credentials: channels.Credentials{}})
	return &Outbound{Bus: b, Registry: channels.NewRegistry(a), Store: store}, a
}

func waitFor(t *testing.T, ch chan string, what string) string {
	t.Helper()
	select {
	case v := <-ch:
		return v
	case <-time.After(3 * time.Second):
		t.Fatalf("timeout: %s", what)
		return ""
	}
}

func TestReplyStopsTypingOfThatChatOnly(t *testing.T) {
	w, a := typingWorker(nil)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	sig := func(chat, id string) contracts.TypingSignal {
		return contracts.TypingSignal{ChannelId: "ch-typing", To: contracts.Party{ExternalId: chat}, MessageId: id}
	}
	go w.showTyping(ctx, sig("a", "a1"))
	waitFor(t, a.started, "a1")
	go w.showTyping(ctx, sig("b", "b1"))
	waitFor(t, a.started, "b1")
	w.showTyping(ctx, sig("a", "a2")) // already typing: returns at once
	w.stopTyping("ch-typing", contracts.Party{ExternalId: "a"})
	if got := waitFor(t, a.stopped, "a1 stop"); got != "a1" {
		t.Fatalf("stopped %s", got)
	}
	if len(a.stopped) != 0 || len(a.started) != 0 {
		t.Fatal("the other chat must keep typing, and a2 must not start")
	}
}

func TestRunTypingReceivesSignals(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	b, err := bus.New(redisURL())
	if err != nil {
		t.Skipf("bus: %v", err)
	}
	defer b.Close()
	if err := b.Ping(ctx); err != nil {
		t.Skipf("redis tak tersedia: %v", err)
	}
	w, a := typingWorker(b)
	go w.RunTyping(ctx)
	sig := contracts.TypingSignal{ChannelId: "ch-typing", To: contracts.Party{ExternalId: "a"}, MessageId: "m1"}
	for i := 0; i < 30 && len(a.started) == 0; i++ { // until the subscription is up
		if err := b.PublishTyping(ctx, &sig); err != nil {
			t.Fatal(err)
		}
		time.Sleep(100 * time.Millisecond)
	}
	if got := waitFor(t, a.started, "signal"); got != "m1" {
		t.Fatalf("got %s", got)
	}
}
