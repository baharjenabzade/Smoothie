package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"time"

	"smoothie/backend-go/internal/config"
	"smoothie/backend-go/internal/leveltest"
	"smoothie/backend-go/internal/server"
)

func main() {
	path := os.Getenv("SMOOTHIE_GO_CONFIG")
	if path == "" {
		path = "../backend/.env"
	}
	cfg, err := config.Load(path)
	if err != nil {
		log.Fatal(err)
	}
	bank, err := leveltest.New()
	if err != nil {
		log.Fatal(err)
	}
	srv := &http.Server{Addr: cfg.Address, Handler: server.New(cfg, bank), ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 90 * time.Second, MaxHeaderBytes: 1 << 20}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	done := make(chan error, 1)
	go func() {
		log.Printf("Smoothie Go migration server listening on %s; legacy backend: %s", cfg.Address, cfg.LegacyURL.Host)
		done <- srv.ListenAndServe()
	}()
	select {
	case err := <-done:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdown); err != nil {
			log.Printf("shutdown: %v", err)
		}
	}
}
