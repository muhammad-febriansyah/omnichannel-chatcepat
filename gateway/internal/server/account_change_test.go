package server

import (
	"context"
	"errors"
	"testing"

	"github.com/chatcepat/gateway/internal/channels"
	"github.com/chatcepat/gateway/internal/contracts"
)

type fakeStatus struct {
	set map[string]string
	err error
}

func (f *fakeStatus) SetChannelStatus(_ context.Context, id, status, _ string) error {
	f.set[id] = status
	return f.err
}

func TestAccountChangeTouchesOnlyThatAccount(t *testing.T) {
	store := channels.NewMapChannelStore()
	for id, waba := range map[string]string{"c1": "111", "c2": "222"} {
		store.Put(id, id, channels.ChannelInfo{Type: contracts.ChannelTypeWaOfficial, Credentials: channels.Credentials{"waba_id": waba}})
	}
	sink := &fakeStatus{set: map[string]string{}}
	s := &Server{Resolver: store, Status: sink}
	change := channels.WAAccountChange{WabaID: "111", Status: "disconnected"}
	if err := s.applyAccountChange(context.Background(), change); err != nil {
		t.Fatal(err)
	}
	if len(sink.set) != 1 || sink.set["c1"] != "disconnected" {
		t.Fatalf("set = %v", sink.set)
	}
	sink.err = errors.New("web down")
	if s.applyAccountChange(context.Background(), change) == nil {
		t.Fatal("a failed save must be reported so Meta retries")
	}
}
