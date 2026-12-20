package ui

import (
	"testing"

	domainConfig "github.com/wensboy/ticube/backend/domain/config"
	domainContext "github.com/wensboy/ticube/backend/domain/context"
)

type configStub map[string]any

func (c configStub) Kind() uint8 { return domainConfig.SourceConfig }

func (c configStub) Lookup(key string) (any, bool) {
	value, found := c[key]
	return value, found
}

func TestMockEnabledReadsConfigValue(t *testing.T) {
	cases := []struct {
		name string
		cfg  domainContext.ConfigContext
		want bool
	}{
		{name: "missing key", cfg: configStub{}, want: false},
		{name: "nil config", cfg: nil, want: false},
		{name: "true text", cfg: configStub{"mock.enable": "true"}, want: true},
		{name: "numeric true", cfg: configStub{"mock.enable": "1"}, want: true},
		{name: "false text", cfg: configStub{"mock.enable": "false"}, want: false},
		{name: "malformed text", cfg: configStub{"mock.enable": "not-a-bool"}, want: false},
		{name: "bool true", cfg: configStub{"mock.enable": true}, want: true},
		{name: "bool false", cfg: configStub{"mock.enable": false}, want: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := mockEnabled(tc.cfg); got != tc.want {
				t.Fatalf("mockEnabled = %v, want %v", got, tc.want)
			}
		})
	}
}
