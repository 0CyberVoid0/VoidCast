package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// --- Input Sanitization ---

var htmlTagRegex = regexp.MustCompile(`<[^>]*>`)

// stripHTML removes all HTML tags then escapes any remaining angle brackets
func stripHTML(s string) string {
	s = htmlTagRegex.ReplaceAllString(s, "")
	s = strings.TrimSpace(s)
	return s
}

// sanitizeNickname strips HTML, limits length, removes control chars
func sanitizeNickname(nick string) string {
	nick = strings.TrimSpace(nick)
	nick = htmlTagRegex.ReplaceAllString(nick, "")
	nick = html.UnescapeString(nick)
	// Remove control characters
	nick = strings.Map(func(r rune) rune {
		if r < 32 || r == 127 {
			return -1
		}
		return r
	}, nick)
	if len(nick) > 32 {
		nick = nick[:32]
	}
	if nick == "" {
		nick = "Anonymous"
	}
	return nick
}

const maxTitleLength = 100

// --- Rate Limiter ---

type RateLimiter struct {
	mu      sync.Mutex
	buckets map[string]*TokenBucket
	rate    float64 // tokens per second
	burst   int
	cleanup time.Duration
}

type TokenBucket struct {
	tokens   float64
	lastTime time.Time
}

func NewRateLimiter(rate float64, burst int) *RateLimiter {
	rl := &RateLimiter{
		buckets: make(map[string]*TokenBucket),
		rate:    rate,
		burst:   burst,
		cleanup: 5 * time.Minute,
	}
	go rl.cleanupLoop()
	return rl
}

func (rl *RateLimiter) Allow(key string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	b, exists := rl.buckets[key]
	if !exists {
		rl.buckets[key] = &TokenBucket{tokens: float64(rl.burst) - 1, lastTime: now}
		return true
	}

	elapsed := now.Sub(b.lastTime).Seconds()
	b.tokens += elapsed * rl.rate
	if b.tokens > float64(rl.burst) {
		b.tokens = float64(rl.burst)
	}
	b.lastTime = now

	if b.tokens >= 1 {
		b.tokens--
		return true
	}
	return false
}

func (rl *RateLimiter) SetRate(rate float64, burst int) {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	rl.rate = rate
	rl.burst = burst
}

func (rl *RateLimiter) cleanupLoop() {
	ticker := time.NewTicker(rl.cleanup)
	defer ticker.Stop()
	for range ticker.C {
		rl.mu.Lock()
		cutoff := time.Now().Add(-rl.cleanup)
		for k, b := range rl.buckets {
			if b.lastTime.Before(cutoff) {
				delete(rl.buckets, k)
			}
		}
		rl.mu.Unlock()
	}
}

// --- Types ---

type StreamMode string

const (
	ModeVideo   StreamMode = "video"
	ModeVoice   StreamMode = "voice"
	ModeOffline StreamMode = "offline"
)

const maxHistorySize = 200

// Allowed reaction emojis
var allowedReactions = map[string]bool{
	"ðŸ”¥": true, "ðŸ‘€": true, "ðŸ’€": true, "â—ˆ": true,
	"ðŸ’œ": true, "ðŸ‘": true, "ðŸ˜‚": true, "ðŸŽµ": true,
}

type WSMessage struct {
	Type      string `json:"type"`
	Nickname  string `json:"nickname,omitempty"`
	Text      string `json:"text,omitempty"`
	Timestamp int64  `json:"timestamp,omitempty"`
	Mode      string `json:"mode,omitempty"`
	Listeners int    `json:"listeners,omitempty"`
	Title     string `json:"streamTitle,omitempty"`
	Action    string `json:"action,omitempty"`
	// Reaction fields
	Emoji string `json:"emoji,omitempty"`
	// Poll fields
	PollID      string            `json:"pollId,omitempty"`
	PollData    *PollData         `json:"pollData,omitempty"`
	VoteOption  string            `json:"voteOption,omitempty"`
	// Alert fields
	AlertLevel  string            `json:"alertLevel,omitempty"` // info, milestone, admin
	// Auth fields (chat messages from authed users)
	Badge       string            `json:"badge,omitempty"`
	ChatColor   string            `json:"chatColor,omitempty"`
	AvatarURL   string            `json:"avatarUrl,omitempty"`
	Verified    bool              `json:"verified,omitempty"`
}

// --- Poll System ---

type PollData struct {
	ID        string         `json:"id"`
	Question  string         `json:"question"`
	Options   []string       `json:"options"`
	Votes     map[string]int `json:"votes"`
	Voters    map[string]string `json:"-"` // addr -> option (prevent double voting)
	CreatedAt int64          `json:"createdAt"`
	EndsAt    int64          `json:"endsAt,omitempty"`
	Active    bool           `json:"active"`
}

// --- Viewer History ---

type ViewerSnapshot struct {
	Timestamp int64 `json:"timestamp"`
	Count     int   `json:"count"`
}

const maxViewerHistory = 360 // 3 hours at 30s intervals

// --- VOD System ---

type VODEntry struct {
	ID        string `json:"id"`
	Room      string `json:"room"`
	Title     string `json:"title"`
	Filename  string `json:"filename"`
	Path      string `json:"path"`      // URL path to serve
	Duration  string `json:"duration"`  // estimated from file mod times
	Size      int64  `json:"size"`
	CreatedAt int64  `json:"createdAt"` // unix ms
	Date      string `json:"date"`      // human-readable
}

const recordingsDir = "/recordings"

// --- Schedule System ---

type ScheduleEntry struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description,omitempty"`
	Room        string `json:"room"`
	StartsAt    int64  `json:"startsAt"` // unix ms
	Duration    int    `json:"duration"`  // minutes
	Date        string `json:"date"`     // human-readable
	Time        string `json:"time"`     // human-readable
}

// --- Room System ---

type RoomInfo struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	Live      bool   `json:"live"`
	Viewers   int    `json:"viewers"`
	Title     string `json:"title"`
}

var roomNames = map[string]string{
	"live/stream": "Main Stage",
	"live/music":  "Music Lounge",
	"live/ctf":    "CTF Arena",
}

// --- Auth System ---

type UserProfile struct {
	ID            string `json:"id"`
	DiscordID     string `json:"discordId"`
	Username      string `json:"username"`
	Discriminator string `json:"discriminator,omitempty"`
	Avatar        string `json:"avatar,omitempty"`
	AvatarURL     string `json:"avatarUrl,omitempty"`
	Badge         string `json:"badge,omitempty"`   // e.g., "VIP", "MOD", "OG"
	ChatColor     string `json:"chatColor,omitempty"`
	CreatedAt     int64  `json:"createdAt"`
	LastSeen      int64  `json:"lastSeen"`
	MessageCount  int    `json:"messageCount"`
	IsAdmin       bool   `json:"isAdmin,omitempty"`
}

type DiscordTokenResponse struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int    `json:"expires_in"`
	RefreshToken string `json:"refresh_token"`
	Scope        string `json:"scope"`
}

type DiscordUser struct {
	ID            string `json:"id"`
	Username      string `json:"username"`
	Discriminator string `json:"discriminator"`
	Avatar        string `json:"avatar"`
	GlobalName    string `json:"global_name"`
}

// JWT implementation (HMAC-SHA256, no external deps)
type JWTClaims struct {
	Sub       string `json:"sub"`       // Discord user ID
	Username  string `json:"username"`
	Avatar    string `json:"avatar"`
	Exp       int64  `json:"exp"`
	Iat       int64  `json:"iat"`
	Jti       string `json:"jti,omitempty"` // JWT ID for revocation
}

func base64URLEncode(data []byte) string {
	return strings.TrimRight(base64.URLEncoding.EncodeToString(data), "=")
}

func base64URLDecode(s string) ([]byte, error) {
	// Add padding back
	switch len(s) % 4 {
	case 2:
		s += "=="
	case 3:
		s += "="
	}
	return base64.URLEncoding.DecodeString(s)
}

func signJWT(claims JWTClaims, secret string) (string, error) {
	header := `{"alg":"HS256","typ":"JWT"}`
	headerB64 := base64URLEncode([]byte(header))

	claimsJSON, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	claimsB64 := base64URLEncode(claimsJSON)

	signingInput := headerB64 + "." + claimsB64
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(signingInput))
	signature := base64URLEncode(mac.Sum(nil))

	return signingInput + "." + signature, nil
}

func verifyJWT(token string, secret string) (*JWTClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, fmt.Errorf("invalid token format")
	}

	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(signingInput))
	expectedSig := base64URLEncode(mac.Sum(nil))

	if !hmac.Equal([]byte(parts[2]), []byte(expectedSig)) {
		return nil, fmt.Errorf("invalid signature")
	}

	claimsJSON, err := base64URLDecode(parts[1])
	if err != nil {
		return nil, fmt.Errorf("invalid claims encoding")
	}

	var claims JWTClaims
	if err := json.Unmarshal(claimsJSON, &claims); err != nil {
		return nil, fmt.Errorf("invalid claims JSON")
	}

	if time.Now().Unix() > claims.Exp {
		return nil, fmt.Errorf("token expired")
	}

	return &claims, nil
}

func generateState() string {
	b := make([]byte, 16)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// --- Clip System ---

type Clip struct {
	ID        string `json:"id"`
	Room      string `json:"room"`
	UserID    string `json:"userId,omitempty"`
	Username  string `json:"username"`
	Title     string `json:"title"`
	Timestamp int64  `json:"timestamp"` // when the clip was created (unix ms)
	StreamTS  int64  `json:"streamTs"`  // approximate stream time offset
	Duration  int    `json:"duration"`  // seconds (default 30)
	URL       string `json:"url,omitempty"`
	CreatedAt int64  `json:"createdAt"`
}

const maxClips = 100

// --- OAuth/Auth Types ---

type OAuthStateEntry struct {
	State        string
	ExpiresAt    int64
	CodeVerifier string // PKCE S256 verifier
}

type AuthCode struct {
	Code      string
	UserID    string // Discord user ID
	ExpiresAt int64
	Used      bool
}

// --- Hex color validation ---

var hexColorRegex = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

// --- User Persistence ---

const userDataPath = "/data/users.json"

func loadUsersFromFile() map[string]*UserProfile {
	users := make(map[string]*UserProfile)
	data, err := os.ReadFile(userDataPath)
	if err != nil {
		if !os.IsNotExist(err) {
			log.Printf("[PERSIST] Error reading users file: %v", err)
		}
		return users
	}
	if err := json.Unmarshal(data, &users); err != nil {
		log.Printf("[PERSIST] Error parsing users file: %v", err)
		return make(map[string]*UserProfile)
	}
	log.Printf("[PERSIST] Loaded %d users from %s", len(users), userDataPath)
	return users
}

func saveUsersToFile(users map[string]*UserProfile) error {
	dir := filepath.Dir(userDataPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("create data dir: %w", err)
	}
	data, err := json.MarshalIndent(users, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal users: %w", err)
	}
	tmpPath := userDataPath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0644); err != nil {
		return fmt.Errorf("write temp file: %w", err)
	}
	if err := os.Rename(tmpPath, userDataPath); err != nil {
		return fmt.Errorf("rename: %w", err)
	}
	return nil
}

type StatusResponse struct {
	Mode      string `json:"mode"`
	Listeners int    `json:"listeners"`
	Title     string `json:"streamTitle"`
}

type ModeRequest struct {
	Mode string `json:"mode"`
}

// MediaMTX API response
type MediaMTXPathList struct {
	Items []MediaMTXPath `json:"items"`
}

type MediaMTXPath struct {
	Name      string              `json:"name"`
	Source    *MediaMTXPathSource `json:"source"`
	Readers   []interface{}       `json:"readers"`
	ReadyTime *string             `json:"readyTime"`
	Tracks    []string            `json:"tracks"`
	BytesRecv int64               `json:"bytesReceived"`
	BytesSent int64               `json:"bytesSent"`
}

type MediaMTXPathSource struct {
	Type string `json:"type"`
}

// --- Hub: manages all WebSocket clients ---

type Client struct {
	conn         *websocket.Conn
	send         chan []byte
	nickname     string
	hub          *Hub
	addr         string
	connectedAt  time.Time
	messagesSent int
	// Auth
	authenticated bool
	discordID     string
	profile       *UserProfile
}

type Hub struct {
	mu         sync.RWMutex
	clients    map[*Client]bool
	broadcast  chan []byte
	register   chan *Client
	unregister chan *Client

	// Stream state
	streamMode   StreamMode
	modeOverride *StreamMode
	streamLive   bool
	streamTitle  string
	mediamtxAPI  string
	adminKey     string

	// Rate limiter
	chatLimiter *RateLimiter

	// Admin stats
	serverStartTime  time.Time
	peakListeners    int
	totalMessages    int
	rateLimitedCount int
	uniqueNicknames  map[string]bool
	messageHistory   []WSMessage
	slowMode         bool
	slowModeSeconds  int
	streamLiveSince  time.Time

	// Cached MediaMTX path data
	cachedStreamPath *MediaMTXPath

	// IP ban list: addr -> expiry time
	bannedIPs map[string]time.Time

	// Phase 3: Engagement
	reactionLimiter *RateLimiter
	activePoll      *PollData
	pollCounter     int
	viewerHistory   []ViewerSnapshot
	totalReactions  int
	alertMilestones map[int]bool // milestones already triggered

	// Phase 4: Content & Discovery
	schedule        []ScheduleEntry
	scheduleCounter int
	cachedPaths     []MediaMTXPath // all active paths

	// Phase 5: Auth & Community
	users           map[string]*UserProfile // discordID -> profile
	jwtSecret       string
	discordClientID string
	discordSecret   string
	discordRedirect string
	oauthStates     map[string]*OAuthStateEntry // state -> entry with PKCE
	authCodes       map[string]*AuthCode        // code -> auth code entry
	revokedTokens   map[string]int64            // jti -> expiry timestamp
	authLimiter     *RateLimiter                // rate limiter for auth endpoints
	clipLimiter     *RateLimiter                // rate limiter for clip creation
	usersDirty      bool                        // flag for debounced persistence
	clips           []Clip
	clipCounter     int
	discordWebhook  string
	liveNotified    bool // prevent duplicate go-live notifications
}

func NewHub() *Hub {
	mediamtxAPI := os.Getenv("MEDIAMTX_API")
	if mediamtxAPI == "" {
		mediamtxAPI = "http://mediamtx:9997"
	}
	adminKey := os.Getenv("ADMIN_KEY")
	if adminKey == "" {
		adminKey = "voidcast-admin"
	}

	return &Hub{
		clients:         make(map[*Client]bool),
		broadcast:       make(chan []byte, 256),
		register:        make(chan *Client),
		unregister:      make(chan *Client),
		streamMode:      ModeOffline,
		streamTitle:     "VoidCast Live",
		mediamtxAPI:     mediamtxAPI,
		adminKey:        adminKey,
		chatLimiter:     NewRateLimiter(0.5, 3),
		serverStartTime: time.Now(),
		uniqueNicknames: make(map[string]bool),
		messageHistory:  make([]WSMessage, 0, maxHistorySize),
		bannedIPs:       make(map[string]time.Time),
		reactionLimiter: NewRateLimiter(1.0, 3),
		viewerHistory:   make([]ViewerSnapshot, 0, maxViewerHistory),
		alertMilestones: make(map[int]bool),
		schedule:        make([]ScheduleEntry, 0),
		cachedPaths:     make([]MediaMTXPath, 0),
		users:           loadUsersFromFile(),
		jwtSecret:       os.Getenv("JWT_SECRET"),
		discordClientID: os.Getenv("DISCORD_CLIENT_ID"),
		discordSecret:   os.Getenv("DISCORD_CLIENT_SECRET"),
		discordRedirect: getEnvOrDefault("DISCORD_REDIRECT_URI", "https://live.voidsecurity.tech/api/auth/callback"),
		oauthStates:     make(map[string]*OAuthStateEntry),
		authCodes:       make(map[string]*AuthCode),
		revokedTokens:   make(map[string]int64),
		authLimiter:     NewRateLimiter(5.0/60.0, 5), // 5 per minute
		clipLimiter:     NewRateLimiter(0.1, 1),       // 1 per 10 seconds
		clips:           make([]Clip, 0, maxClips),
		discordWebhook:  os.Getenv("DISCORD_WEBHOOK_URL"),
	}
}


// validateJWTSecret checks that JWT_SECRET is set and strong enough
func validateJWTSecret(hub *Hub) {
	if hub.jwtSecret == "" {
		if os.Getenv("DEV_MODE") == "true" {
			hub.jwtSecret = "dev-mode-insecure-jwt-secret-do-not-use-in-production!!"
			log.Println("[SECURITY] WARNING: No JWT_SECRET set. Using insecure dev secret. DO NOT USE IN PRODUCTION.")
		} else {
			log.Fatal("[SECURITY] FATAL: JWT_SECRET environment variable is required and must be at least 32 characters. Set DEV_MODE=true to bypass.")
		}
	} else if len(hub.jwtSecret) < 32 {
		if os.Getenv("DEV_MODE") == "true" {
			log.Println("[SECURITY] WARNING: JWT_SECRET is shorter than 32 characters. This is insecure.")
		} else {
			log.Fatal("[SECURITY] FATAL: JWT_SECRET must be at least 32 characters.")
		}
	}
}

// generatePKCEVerifier creates a random code_verifier for PKCE
func generatePKCEVerifier() string {
	b := make([]byte, 32)
	rand.Read(b)
	return base64URLEncode(b)
}

// generatePKCEChallenge computes S256 code_challenge from verifier
func generatePKCEChallenge(verifier string) string {
	h := sha256.Sum256([]byte(verifier))
	return base64URLEncode(h[:])
}

// generateJTI creates a unique JWT ID
func generateJTI() string {
	b := make([]byte, 16)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// generateAuthCode creates a random auth code
func generateAuthCode() string {
	b := make([]byte, 32)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// isTokenRevoked checks if a JWT ID has been revoked
func (h *Hub) isTokenRevoked(jti string) bool {
	if jti == "" {
		return false // legacy tokens without jti are allowed
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	_, revoked := h.revokedTokens[jti]
	return revoked
}

// revokeToken adds a token's JTI to the revocation list
func (h *Hub) revokeToken(jti string, exp int64) {
	h.mu.Lock()
	h.revokedTokens[jti] = exp
	h.mu.Unlock()
}

// cleanupRevokedTokens periodically removes expired revocations
func (h *Hub) cleanupRevokedTokens() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		h.mu.Lock()
		now := time.Now().Unix()
		for jti, exp := range h.revokedTokens {
			if now > exp {
				delete(h.revokedTokens, jti)
			}
		}
		h.mu.Unlock()
	}
}

// markUsersDirty flags that users need to be persisted
func (h *Hub) markUsersDirty() {
	h.mu.Lock()
	h.usersDirty = true
	h.mu.Unlock()
}

// persistUsersLoop debounced persistence - saves every 30 seconds if dirty
func (h *Hub) persistUsersLoop() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		h.mu.Lock()
		dirty := h.usersDirty
		if dirty {
			h.usersDirty = false
		}
		h.mu.Unlock()
		if dirty {
			h.flushUsers()
		}
	}
}

// flushUsers saves users to disk immediately
func (h *Hub) flushUsers() {
	h.mu.RLock()
	usersCopy := make(map[string]*UserProfile, len(h.users))
	for k, v := range h.users {
		cp := *v
		usersCopy[k] = &cp
	}
	h.mu.RUnlock()
	if err := saveUsersToFile(usersCopy); err != nil {
		log.Printf("[PERSIST] Error saving users: %v", err)
	} else {
		log.Printf("[PERSIST] Saved %d users to disk", len(usersCopy))
	}
}

// cleanupAuthCodes removes expired auth codes
func (h *Hub) cleanupAuthCodes() {
	ticker := time.NewTicker(1 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		h.mu.Lock()
		now := time.Now().Unix()
		for code, ac := range h.authCodes {
			if now > ac.ExpiresAt || ac.Used {
				delete(h.authCodes, code)
			}
		}
		h.mu.Unlock()
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			h.uniqueNicknames[client.nickname] = true
			count := len(h.clients)
			if count > h.peakListeners {
				h.peakListeners = count
			}
			h.mu.Unlock()
			log.Printf("[HUB] Client connected: %s (total: %d)", client.nickname, count)
			h.broadcastStatus()
			h.broadcastMessage(WSMessage{
				Type:      "system",
				Text:      fmt.Sprintf("%s entered the void", client.nickname),
				Timestamp: time.Now().UnixMilli(),
			})

			// Milestone alerts
			milestones := []int{5, 10, 25, 50, 100, 250, 500}
			for _, m := range milestones {
				if count >= m && !h.alertMilestones[m] {
					h.alertMilestones[m] = true
					go h.broadcastMessage(WSMessage{
						Type:       "alert",
						Text:       fmt.Sprintf("â—ˆ %d SOULS IN THE VOID â—ˆ", m),
						AlertLevel: "milestone",
						Timestamp:  time.Now().UnixMilli(),
					})
				}
			}

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				close(client.send)
			}
			count := len(h.clients)
			h.mu.Unlock()
			log.Printf("[HUB] Client disconnected: %s (total: %d)", client.nickname, count)
			h.broadcastStatus()
			h.broadcastMessage(WSMessage{
				Type:      "system",
				Text:      fmt.Sprintf("%s left the void", client.nickname),
				Timestamp: time.Now().UnixMilli(),
			})

		case message := <-h.broadcast:
			h.mu.RLock()
			for client := range h.clients {
				select {
				case client.send <- message:
				default:
					close(client.send)
					delete(h.clients, client)
				}
			}
			h.mu.RUnlock()
		}
	}
}

func (h *Hub) broadcastMessage(msg WSMessage) {
	data, err := json.Marshal(msg)
	if err != nil {
		log.Printf("[HUB] Marshal error: %v", err)
		return
	}
	h.broadcast <- data
}

func (h *Hub) addToHistory(msg WSMessage) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.messageHistory) >= maxHistorySize {
		h.messageHistory = h.messageHistory[1:]
	}
	h.messageHistory = append(h.messageHistory, msg)
}

func (h *Hub) broadcastStatus() {
	h.mu.RLock()
	count := len(h.clients)
	mode := h.getEffectiveMode()
	title := h.streamTitle
	h.mu.RUnlock()

	h.broadcastMessage(WSMessage{
		Type:      "status",
		Mode:      string(mode),
		Listeners: count,
		Title:     title,
		Timestamp: time.Now().UnixMilli(),
	})
}

func (h *Hub) getEffectiveMode() StreamMode {
	if h.modeOverride != nil {
		return *h.modeOverride
	}
	if h.streamLive {
		return ModeVideo
	}
	return ModeOffline
}

func (h *Hub) ListenerCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients)
}

// --- Ban Management ---

func (h *Hub) IsIPBanned(addr string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	exp, ok := h.bannedIPs[addr]
	if !ok {
		return false
	}
	return time.Now().Before(exp)
}

func (h *Hub) BanIP(addr string, duration time.Duration) {
	h.mu.Lock()
	h.bannedIPs[addr] = time.Now().Add(duration)
	h.mu.Unlock()
}

func (h *Hub) UnbanIP(addr string) {
	h.mu.Lock()
	delete(h.bannedIPs, addr)
	h.mu.Unlock()
}

func (h *Hub) CleanExpiredBans() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		h.mu.Lock()
		now := time.Now()
		for ip, exp := range h.bannedIPs {
			if now.After(exp) {
				delete(h.bannedIPs, ip)
				log.Printf("[BAN] Expired ban for IP hash: %s", hashIP(ip))
			}
		}
		h.mu.Unlock()
	}
}

// --- MediaMTX Polling ---

func (h *Hub) PollMediaMTX() {
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()

	for range ticker.C {
		wasLive := h.streamLive
		allPaths := h.fetchAllPaths()
		var pathData *MediaMTXPath
		for i, p := range allPaths {
			if p.Name == "live/stream" {
				pathData = &allPaths[i]
				break
			}
		}

		h.mu.Lock()
		h.cachedStreamPath = pathData
		h.cachedPaths = allPaths
		h.mu.Unlock()

		h.streamLive = pathData != nil && pathData.Source != nil && pathData.Source.Type != ""

		if wasLive != h.streamLive {
			if h.streamLive {
				h.mu.Lock()
				h.streamLiveSince = time.Now()
				h.mu.Unlock()
				log.Println("[STREAM] Stream went LIVE")
				go h.sendLiveNotification()
			} else {
				log.Println("[STREAM] Stream went OFFLINE")
				h.liveNotified = false
			}
			h.broadcastStatus()
		}
	}
}

func (h *Hub) fetchAllPaths() []MediaMTXPath {
	url := h.mediamtxAPI + "/v3/paths/list"
	client := &http.Client{Timeout: 2 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil
	}

	var pathList MediaMTXPathList
	if err := json.Unmarshal(body, &pathList); err != nil {
		return nil
	}

	return pathList.Items
}

// --- Client read/write pumps ---

var allowedOrigins = map[string]bool{
	"https://live.voidsecurity.tech": true,
	"https://voidsecurity.tech":     true,
	"http://localhost":               true,
	"http://localhost:80":            true,
	"http://localhost:3001":          true,
	"http://127.0.0.1":              true,
	"http://127.0.0.1:80":           true,
}

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		origin := r.Header.Get("Origin")
		if origin == "" {
			return true // Allow no-origin (direct WS clients)
		}
		return allowedOrigins[origin]
	},
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
}

func (c *Client) readPump() {
	defer func() {
		c.hub.unregister <- c
		c.conn.Close()
	}()
	c.conn.SetReadLimit(4096)
	c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	for {
		_, message, err := c.conn.ReadMessage()
		if err != nil {
			break
		}

		var incoming WSMessage
		if err := json.Unmarshal(message, &incoming); err != nil {
			continue
		}

		// Handle reactions
		if incoming.Type == "reaction" && incoming.Emoji != "" {
			if !allowedReactions[incoming.Emoji] {
				continue
			}
			if !c.hub.reactionLimiter.Allow(c.addr) {
				continue // silently drop excess reactions
			}
			c.hub.mu.Lock()
			c.hub.totalReactions++
			c.hub.mu.Unlock()
			outgoing := WSMessage{
				Type:      "reaction",
				Nickname:  c.nickname,
				Emoji:     incoming.Emoji,
				Timestamp: time.Now().UnixMilli(),
			}
			data, _ := json.Marshal(outgoing)
			c.hub.broadcast <- data
			continue
		}

		// Handle poll votes
		if incoming.Type == "vote" && incoming.VoteOption != "" {
			c.hub.mu.Lock()
			poll := c.hub.activePoll
			if poll != nil && poll.Active {
				// Check if already voted
				if _, voted := poll.Voters[c.addr]; !voted {
					// Validate option exists
					validOption := false
					for _, opt := range poll.Options {
						if opt == incoming.VoteOption {
							validOption = true
							break
						}
					}
					if validOption {
						poll.Voters[c.addr] = incoming.VoteOption
						poll.Votes[incoming.VoteOption]++
						// Broadcast updated poll
						go c.hub.broadcastMessage(WSMessage{
							Type:      "poll_update",
							PollID:    poll.ID,
							PollData:  poll,
							Timestamp: time.Now().UnixMilli(),
						})
					}
				}
			}
			c.hub.mu.Unlock()
			continue
		}

		if incoming.Type == "chat" && strings.TrimSpace(incoming.Text) != "" {
			// Rate limit check
			if !c.hub.chatLimiter.Allow(c.addr) {
				c.hub.mu.Lock()
				c.hub.rateLimitedCount++
				c.hub.mu.Unlock()

				warning := WSMessage{
					Type:      "system",
					Text:      "Rate limit exceeded. Slow down.",
					Timestamp: time.Now().UnixMilli(),
				}
				if data, err := json.Marshal(warning); err == nil {
					select {
					case c.send <- data:
					default:
					}
				}
				continue
			}

			// Sanitize: strip HTML, cap message length at 500 chars
			text := stripHTML(strings.TrimSpace(incoming.Text))
			if len(text) > 500 {
				text = text[:500]
			}

			// Chat commands
			if strings.HasPrefix(text, "/") {
				cmdResponse := c.hub.handleChatCommand(text, c.nickname)
				if cmdResponse != "" {
					sysMsg := WSMessage{
						Type:      "system",
						Text:      cmdResponse,
						Timestamp: time.Now().UnixMilli(),
					}
					c.hub.addToHistory(sysMsg)
					data, _ := json.Marshal(sysMsg)
					c.hub.broadcast <- data
				}
				continue
			}

			outgoing := WSMessage{
				Type:      "chat",
				Nickname:  c.nickname,
				Text:      text,
				Timestamp: time.Now().UnixMilli(),
				Verified:  c.authenticated,
			}
			if c.profile != nil {
				outgoing.Badge = c.profile.Badge
				outgoing.ChatColor = c.profile.ChatColor
				outgoing.AvatarURL = c.profile.AvatarURL
			}

			c.messagesSent++
			if c.authenticated && c.profile != nil {
				c.hub.mu.Lock()
				c.profile.MessageCount++
				c.hub.mu.Unlock()
			}
			c.hub.mu.Lock()
			c.hub.totalMessages++
			c.hub.mu.Unlock()

			c.hub.addToHistory(outgoing)

			data, _ := json.Marshal(outgoing)
			c.hub.broadcast <- data
		}
	}
}

func (c *Client) writePump() {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()

	for {
		select {
		case message, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}

		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

// --- Chat Commands ---

func (h *Hub) handleChatCommand(text, nickname string) string {
	parts := strings.Fields(text)
	if len(parts) == 0 {
		return ""
	}
	cmd := strings.ToLower(parts[0])

	switch cmd {
	case "/shrug":
		return fmt.Sprintf("%s Â¯\\_(ãƒ„)_/Â¯", nickname)
	case "/void":
		return fmt.Sprintf("%s stares into the void... the void stares back â—ˆ", nickname)
	case "/lurk":
		return fmt.Sprintf("%s has entered lurk mode ðŸ‘€", nickname)
	case "/unlurk":
		return fmt.Sprintf("%s has returned from the shadows", nickname)
	case "/gg":
		return fmt.Sprintf("%s says GG ðŸŽ®", nickname)
	case "/salute":
		return fmt.Sprintf("%s salutes the void o7", nickname)
	case "/glitch":
		return fmt.Sprintf("â–ˆâ–“â–’â–‘ %s â–‘â–’â–“â–ˆ GÌ·LÌ·IÌ·TÌ·CÌ·HÌ· Ì·DÌ·EÌ·TÌ·EÌ·CÌ·TÌ·EÌ·DÌ·", nickname)
	case "/uptime":
		h.mu.RLock()
		live := h.streamLive
		since := h.streamLiveSince
		h.mu.RUnlock()
		if !live {
			return "Stream is currently offline"
		}
		d := time.Since(since)
		return fmt.Sprintf("Stream uptime: %02d:%02d:%02d", int(d.Hours()), int(d.Minutes())%60, int(d.Seconds())%60)
	case "/viewers":
		return fmt.Sprintf("Current viewers: %d", h.ListenerCount())
	case "/help":
		return "Commands: /shrug /void /lurk /unlurk /gg /salute /glitch /uptime /viewers /help"
	default:
		return ""
	}
}

// --- Viewer History Tracker ---

func (h *Hub) TrackViewerHistory() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		h.mu.Lock()
		count := len(h.clients)
		if len(h.viewerHistory) >= maxViewerHistory {
			h.viewerHistory = h.viewerHistory[1:]
		}
		h.viewerHistory = append(h.viewerHistory, ViewerSnapshot{
			Timestamp: time.Now().UnixMilli(),
			Count:     count,
		})
		h.mu.Unlock()
	}
}

// --- Helpers ---

func getEnvOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func hashIP(ip string) string {
	h := sha256.Sum256([]byte(ip))
	return fmt.Sprintf("%x", h[:3])
}

func (h *Hub) adminAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		key := r.Header.Get("X-Admin-Key")
		if key != h.adminKey {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		next(w, r)
	}
}

// --- HTTP Handlers ---

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if allowedOrigins[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Admin-Key")
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (h *Hub) handleStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(StatusResponse{
		Mode:      string(h.getEffectiveMode()),
		Listeners: h.ListenerCount(),
		Title:     h.streamTitle,
	})
}

func (h *Hub) handleMode(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	key := r.Header.Get("X-Admin-Key")
	if key != h.adminKey {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var req ModeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	switch StreamMode(req.Mode) {
	case ModeVideo, ModeVoice, ModeOffline:
		mode := StreamMode(req.Mode)
		h.mu.Lock()
		h.modeOverride = &mode
		h.mu.Unlock()
		log.Printf("[ADMIN] Mode override set to: %s", req.Mode)
	case "auto":
		h.mu.Lock()
		h.modeOverride = nil
		h.mu.Unlock()
		log.Println("[ADMIN] Mode override cleared (auto)")
	default:
		http.Error(w, "Invalid mode", http.StatusBadRequest)
		return
	}

	h.broadcastStatus()
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(StatusResponse{
		Mode:      string(h.getEffectiveMode()),
		Listeners: h.ListenerCount(),
		Title:     h.streamTitle,
	})
}

func (h *Hub) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("[WS] Upgrade error: %v", err)
		return
	}

	nickname := sanitizeNickname(r.URL.Query().Get("nickname"))

	addr := r.Header.Get("X-Real-IP")
	if addr == "" {
		addr = r.RemoteAddr
	}

	// Reject banned IPs
	if h.IsIPBanned(addr) {
		conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"system","text":"You are temporarily banned."}`))
		conn.Close()
		log.Printf("[BAN] Rejected connection from banned IP: %s", hashIP(addr))
		return
	}

	// Check JWT auth
	var profile *UserProfile
	var authenticated bool
	var discordID string
	token := r.URL.Query().Get("token")
	if token != "" {
		claims, err := verifyJWT(token, h.jwtSecret)
		if err == nil && !h.isTokenRevoked(claims.Jti) {
			h.mu.RLock()
			if u, ok := h.users[claims.Sub]; ok {
				profile = u
				nickname = u.Username
				authenticated = true
				discordID = claims.Sub
				u.LastSeen = time.Now().UnixMilli()
			}
			h.mu.RUnlock()
		}
	}

	client := &Client{
		conn:          conn,
		send:          make(chan []byte, 256),
		nickname:      nickname,
		hub:           h,
		addr:          addr,
		connectedAt:   time.Now(),
		authenticated: authenticated,
		discordID:     discordID,
		profile:       profile,
	}

	h.register <- client

	go client.writePump()
	client.readPump()
}

// --- Admin Handlers ---

func (h *Hub) handleAdminStats(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	current := len(h.clients)
	peak := h.peakListeners
	totalUnique := len(h.uniqueNicknames)
	totalMsgs := h.totalMessages
	rateLimited := h.rateLimitedCount
	totalReactions := h.totalReactions
	hasPoll := h.activePoll != nil && h.activePoll.Active
	mode := string(h.getEffectiveMode())
	live := h.streamLive
	override := h.modeOverride
	serverStart := h.serverStartTime
	streamStart := h.streamLiveSince

	// Messages per minute from history
	oneMinAgo := time.Now().Add(-1 * time.Minute).UnixMilli()
	mpmCount := 0
	for _, msg := range h.messageHistory {
		if msg.Type == "chat" && msg.Timestamp >= oneMinAgo {
			mpmCount++
		}
	}
	h.mu.RUnlock()

	var streamUptime float64
	if live {
		streamUptime = time.Since(streamStart).Seconds()
	}

	var memStats runtime.MemStats
	runtime.ReadMemStats(&memStats)

	var modeOverrideVal interface{}
	if override != nil {
		modeOverrideVal = string(*override)
	}

	resp := map[string]interface{}{
		"listeners": map[string]interface{}{
			"current":      current,
			"peak":         peak,
			"total_unique": totalUnique,
		},
		"stream": map[string]interface{}{
			"live":           live,
			"uptime_seconds": int(streamUptime),
			"mode":           mode,
			"mode_override":  modeOverrideVal,
		},
		"chat": map[string]interface{}{
			"messages_total":      totalMsgs,
			"messages_per_minute": float64(mpmCount),
			"rate_limited_count":  rateLimited,
		},
		"engagement": map[string]interface{}{
			"reactions_total": totalReactions,
			"poll_active":     hasPoll,
		},
		"server": map[string]interface{}{
			"uptime_seconds": int(time.Since(serverStart).Seconds()),
			"goroutines":     runtime.NumGoroutine(),
			"memory_mb":      float64(memStats.Alloc) / 1024 / 1024,
		},
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *Hub) handleAdminListeners(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	listeners := make([]map[string]interface{}, 0, len(h.clients))
	for c := range h.clients {
		listeners = append(listeners, map[string]interface{}{
			"nickname":      c.nickname,
			"connected_at":  c.connectedAt.UTC().Format(time.RFC3339),
			"ip_hash":       hashIP(c.addr),
			"messages_sent": c.messagesSent,
		})
	}
	h.mu.RUnlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"listeners": listeners,
	})
}

func (h *Hub) handleAdminStream(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	pathData := h.cachedStreamPath
	live := h.streamLive
	liveSince := h.streamLiveSince
	h.mu.RUnlock()

	resp := map[string]interface{}{
		"path":  "live/stream",
		"ready": live,
	}

	if pathData != nil && pathData.Source != nil {
		resp["source_type"] = pathData.Source.Type
		resp["tracks"] = pathData.Tracks
		resp["inbound_bytes"] = pathData.BytesRecv
		resp["outbound_bytes"] = pathData.BytesSent
		resp["readers"] = len(pathData.Readers)
		if live {
			d := time.Since(liveSince)
			hours := int(d.Hours())
			mins := int(d.Minutes()) % 60
			secs := int(d.Seconds()) % 60
			resp["uptime"] = fmt.Sprintf("%02d:%02d:%02d", hours, mins, secs)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *Hub) handleAdminChatClear(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.Lock()
	h.messageHistory = h.messageHistory[:0]
	h.mu.Unlock()

	h.broadcastMessage(WSMessage{
		Type:      "system",
		Text:      "[ADMIN] Chat cleared",
		Timestamp: time.Now().UnixMilli(),
	})
	h.broadcastMessage(WSMessage{
		Type:      "command",
		Action:    "clear_chat",
		Timestamp: time.Now().UnixMilli(),
	})

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}

func (h *Hub) handleAdminSlowMode(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Enabled bool `json:"enabled"`
		Seconds int  `json:"seconds"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Validate: if enabled, seconds must be 1-300
	if req.Enabled {
		if req.Seconds < 1 {
			req.Seconds = 1
		}
		if req.Seconds > 300 {
			req.Seconds = 300
		}
	}

	h.mu.Lock()
	h.slowMode = req.Enabled
	h.slowModeSeconds = req.Seconds
	h.mu.Unlock()

	if req.Enabled && req.Seconds > 0 {
		rate := 1.0 / float64(req.Seconds)
		h.chatLimiter.SetRate(rate, 1)
		log.Printf("[ADMIN] Slow mode ON: %ds", req.Seconds)
	} else {
		h.chatLimiter.SetRate(0.5, 3)
		log.Println("[ADMIN] Slow mode OFF")
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"slow_mode": req.Enabled,
		"seconds":   req.Seconds,
	})
}

func (h *Hub) handleAdminBan(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Nickname string `json:"nickname"`
		Minutes  int    `json:"minutes"` // ban duration in minutes, default 30
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	if req.Minutes <= 0 {
		req.Minutes = 30
	}

	h.mu.RLock()
	var target *Client
	for c := range h.clients {
		if c.nickname == req.Nickname {
			target = c
			break
		}
	}
	h.mu.RUnlock()

	if target == nil {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	// Ban the IP
	duration := time.Duration(req.Minutes) * time.Minute
	h.BanIP(target.addr, duration)

	// Notify and disconnect
	banMsg := WSMessage{
		Type:      "system",
		Text:      fmt.Sprintf("You have been banned for %d minutes.", req.Minutes),
		Timestamp: time.Now().UnixMilli(),
	}
	if data, err := json.Marshal(banMsg); err == nil {
		select {
		case target.send <- data:
		default:
		}
	}

	go func() {
		time.Sleep(100 * time.Millisecond)
		target.conn.Close()
	}()

	log.Printf("[ADMIN] Banned user: %s (IP hash: %s) for %d minutes", req.Nickname, hashIP(target.addr), req.Minutes)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":   "ok",
		"banned":   req.Nickname,
		"minutes":  req.Minutes,
		"ip_hash":  hashIP(target.addr),
		"expires":  time.Now().Add(duration).UTC().Format(time.RFC3339),
	})
}

func (h *Hub) handleAdminUnban(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		IPHash string `json:"ip_hash"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Find and unban by hash match
	h.mu.Lock()
	found := false
	for ip := range h.bannedIPs {
		if hashIP(ip) == req.IPHash {
			delete(h.bannedIPs, ip)
			found = true
			log.Printf("[ADMIN] Unbanned IP hash: %s", req.IPHash)
			break
		}
	}
	h.mu.Unlock()

	if !found {
		http.Error(w, "Ban not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok", "unbanned": req.IPHash})
}

func (h *Hub) handleAdminBanList(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	bans := make([]map[string]interface{}, 0)
	now := time.Now()
	for ip, exp := range h.bannedIPs {
		if now.Before(exp) {
			bans = append(bans, map[string]interface{}{
				"ip_hash":    hashIP(ip),
				"expires":    exp.UTC().Format(time.RFC3339),
				"remaining_minutes": int(exp.Sub(now).Minutes()),
			})
		}
	}
	h.mu.RUnlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{"bans": bans, "count": len(bans)})
}

func (h *Hub) handleAdminTitle(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Title string `json:"title"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Sanitize and cap title
	title := stripHTML(strings.TrimSpace(req.Title))
	if len(title) > maxTitleLength {
		title = title[:maxTitleLength]
	}
	if title == "" {
		http.Error(w, "Title cannot be empty", http.StatusBadRequest)
		return
	}
	req.Title = title

	h.mu.Lock()
	h.streamTitle = req.Title
	h.mu.Unlock()

	log.Printf("[ADMIN] Title updated: %s", req.Title)
	h.broadcastStatus()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok", "title": req.Title})
}

func (h *Hub) handleAdminHistory(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	limit := 50
	if l := r.URL.Query().Get("limit"); l != "" {
		if v, err := strconv.Atoi(l); err == nil && v > 0 {
			limit = v
		}
	}
	if limit > 200 {
		limit = 200
	}

	h.mu.RLock()
	history := h.messageHistory
	start := 0
	if len(history) > limit {
		start = len(history) - limit
	}
	result := make([]WSMessage, len(history[start:]))
	copy(result, history[start:])
	h.mu.RUnlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"messages": result,
		"count":    len(result),
	})
}

// --- Poll Admin Handlers ---

func (h *Hub) handleAdminPollCreate(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Question string   `json:"question"`
		Options  []string `json:"options"`
		Duration int      `json:"duration"` // seconds, 0 = unlimited
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	req.Question = stripHTML(strings.TrimSpace(req.Question))
	if req.Question == "" || len(req.Options) < 2 || len(req.Options) > 6 {
		http.Error(w, "Need question and 2-6 options", http.StatusBadRequest)
		return
	}

	// Sanitize options
	for i, opt := range req.Options {
		req.Options[i] = stripHTML(strings.TrimSpace(opt))
		if req.Options[i] == "" {
			http.Error(w, "Empty option not allowed", http.StatusBadRequest)
			return
		}
	}

	h.mu.Lock()
	h.pollCounter++
	pollID := fmt.Sprintf("poll_%d", h.pollCounter)
	votes := make(map[string]int)
	for _, opt := range req.Options {
		votes[opt] = 0
	}

	var endsAt int64
	if req.Duration > 0 {
		endsAt = time.Now().Add(time.Duration(req.Duration) * time.Second).UnixMilli()
	}

	h.activePoll = &PollData{
		ID:        pollID,
		Question:  req.Question,
		Options:   req.Options,
		Votes:     votes,
		Voters:    make(map[string]string),
		CreatedAt: time.Now().UnixMilli(),
		EndsAt:    endsAt,
		Active:    true,
	}
	poll := h.activePoll
	h.mu.Unlock()

	log.Printf("[ADMIN] Poll created: %s", req.Question)

	// Broadcast poll to all viewers
	h.broadcastMessage(WSMessage{
		Type:     "poll",
		PollID:   pollID,
		PollData: poll,
		Text:     req.Question,
		Timestamp: time.Now().UnixMilli(),
	})

	// Auto-close timer
	if req.Duration > 0 {
		go func() {
			time.Sleep(time.Duration(req.Duration) * time.Second)
			h.closePoll()
		}()
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(poll)
}

func (h *Hub) handleAdminPollClose(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	result := h.closePoll()
	if result == nil {
		http.Error(w, "No active poll", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func (h *Hub) handleAdminPollStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	poll := h.activePoll
	h.mu.RUnlock()

	if poll == nil {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{"active": false})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(poll)
}

func (h *Hub) closePoll() *PollData {
	h.mu.Lock()
	poll := h.activePoll
	if poll == nil || !poll.Active {
		h.mu.Unlock()
		return nil
	}
	poll.Active = false
	h.mu.Unlock()

	log.Printf("[ADMIN] Poll closed: %s", poll.Question)

	// Find winner
	maxVotes := 0
	winner := ""
	totalVotes := 0
	for opt, count := range poll.Votes {
		totalVotes += count
		if count > maxVotes {
			maxVotes = count
			winner = opt
		}
	}

	resultText := fmt.Sprintf("â—ˆ POLL CLOSED: \"%s\" â€” Winner: %s (%d/%d votes)", poll.Question, winner, maxVotes, totalVotes)
	if totalVotes == 0 {
		resultText = fmt.Sprintf("â—ˆ POLL CLOSED: \"%s\" â€” No votes cast", poll.Question)
	}

	h.broadcastMessage(WSMessage{
		Type:      "poll_end",
		PollID:    poll.ID,
		PollData:  poll,
		Text:      resultText,
		Timestamp: time.Now().UnixMilli(),
	})

	return poll
}

// --- Admin Alert Handler ---

func (h *Hub) handleAdminAlert(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Text  string `json:"text"`
		Level string `json:"level"` // info, admin, milestone
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	text := stripHTML(strings.TrimSpace(req.Text))
	if text == "" || len(text) > 200 {
		http.Error(w, "Alert text required (max 200 chars)", http.StatusBadRequest)
		return
	}

	level := req.Level
	if level == "" {
		level = "admin"
	}

	h.broadcastMessage(WSMessage{
		Type:       "alert",
		Text:       text,
		AlertLevel: level,
		Timestamp:  time.Now().UnixMilli(),
	})

	log.Printf("[ADMIN] Alert sent: [%s] %s", level, text)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}

// --- Viewer History Handler ---

func (h *Hub) handleAdminViewerHistory(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	result := make([]ViewerSnapshot, len(h.viewerHistory))
	copy(result, h.viewerHistory)
	h.mu.RUnlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"history": result,
		"count":   len(result),
	})
}

// --- Phase 5: Auth Handlers ---

func (h *Hub) handleAuthDiscord(w http.ResponseWriter, r *http.Request) {
	if h.discordClientID == "" {
		http.Error(w, "Discord OAuth not configured", http.StatusServiceUnavailable)
		return
	}

	// Rate limit
	addr := r.Header.Get("X-Real-IP")
	if addr == "" {
		addr = r.RemoteAddr
	}
	if !h.authLimiter.Allow(addr) {
		http.Error(w, "Too many requests", http.StatusTooManyRequests)
		return
	}

	state := generateState()
	verifier := generatePKCEVerifier()
	challenge := generatePKCEChallenge(verifier)

	h.mu.Lock()
	h.oauthStates[state] = &OAuthStateEntry{
		ExpiresAt:    time.Now().Add(10 * time.Minute).Unix(),
		CodeVerifier: verifier,
	}
	h.mu.Unlock()

	// Clean expired states
	go func() {
		h.mu.Lock()
		now := time.Now().Unix()
		for s, entry := range h.oauthStates {
			if now > entry.ExpiresAt {
				delete(h.oauthStates, s)
			}
		}
		h.mu.Unlock()
	}()

	params := url.Values{
		"client_id":             {h.discordClientID},
		"redirect_uri":         {h.discordRedirect},
		"response_type":        {"code"},
		"scope":                {"identify"},
		"state":                {state},
		"code_challenge":       {challenge},
		"code_challenge_method": {"S256"},
	}

	http.Redirect(w, r, "https://discord.com/api/oauth2/authorize?"+params.Encode(), http.StatusTemporaryRedirect)
}

func (h *Hub) handleAuthCallback(w http.ResponseWriter, r *http.Request) {
	// Rate limit
	addr := r.Header.Get("X-Real-IP")
	if addr == "" {
		addr = r.RemoteAddr
	}
	if !h.authLimiter.Allow(addr) {
		http.Error(w, "Too many requests", http.StatusTooManyRequests)
		return
	}

	code := r.URL.Query().Get("code")
	state := r.URL.Query().Get("state")

	if code == "" || state == "" {
		http.Error(w, "Missing code or state", http.StatusBadRequest)
		return
	}

	// Verify state and get PKCE verifier
	h.mu.Lock()
	stateEntry, ok := h.oauthStates[state]
	if ok {
		delete(h.oauthStates, state)
	}
	h.mu.Unlock()

	if !ok || time.Now().Unix() > stateEntry.ExpiresAt {
		http.Error(w, "Invalid or expired state", http.StatusBadRequest)
		return
	}

	// Exchange code for token (with PKCE verifier)
	tokenData := url.Values{
		"client_id":     {h.discordClientID},
		"client_secret": {h.discordSecret},
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"redirect_uri":  {h.discordRedirect},
		"code_verifier": {stateEntry.CodeVerifier},
	}

	resp, err := http.PostForm("https://discord.com/api/oauth2/token", tokenData)
	if err != nil {
		log.Printf("[AUTH] Token exchange error: %v", err)
		http.Error(w, "Auth failed", http.StatusInternalServerError)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		body, _ := io.ReadAll(resp.Body)
		log.Printf("[AUTH] Token exchange failed: %s", string(body))
		http.Error(w, "Auth failed", http.StatusInternalServerError)
		return
	}

	var tokenResp DiscordTokenResponse
	if err := json.NewDecoder(resp.Body).Decode(&tokenResp); err != nil {
		http.Error(w, "Auth failed", http.StatusInternalServerError)
		return
	}

	// Fetch user info
	userReq, _ := http.NewRequest("GET", "https://discord.com/api/users/@me", nil)
	userReq.Header.Set("Authorization", tokenResp.TokenType+" "+tokenResp.AccessToken)

	client := &http.Client{Timeout: 5 * time.Second}
	userResp, err := client.Do(userReq)
	if err != nil {
		http.Error(w, "Failed to fetch user", http.StatusInternalServerError)
		return
	}
	defer userResp.Body.Close()

	var discordUser DiscordUser
	if err := json.NewDecoder(userResp.Body).Decode(&discordUser); err != nil {
		http.Error(w, "Failed to parse user", http.StatusInternalServerError)
		return
	}

	// Build avatar URL
	avatarURL := ""
	if discordUser.Avatar != "" {
		avatarURL = fmt.Sprintf("https://cdn.discordapp.com/avatars/%s/%s.png?size=64", discordUser.ID, discordUser.Avatar)
	}

	displayName := discordUser.GlobalName
	if displayName == "" {
		displayName = discordUser.Username
	}

	// Create or update user profile
	h.mu.Lock()
	profile, exists := h.users[discordUser.ID]
	if !exists {
		profile = &UserProfile{
			ID:        discordUser.ID,
			DiscordID: discordUser.ID,
			Username:  displayName,
			Avatar:    discordUser.Avatar,
			AvatarURL: avatarURL,
			Badge:     "VOID",
			ChatColor: "#9945ff",
			CreatedAt: time.Now().UnixMilli(),
		}
		h.users[discordUser.ID] = profile
		log.Printf("[AUTH] New user registered: %s (%s)", displayName, discordUser.ID)
	} else {
		profile.Username = displayName
		profile.Avatar = discordUser.Avatar
		profile.AvatarURL = avatarURL
		log.Printf("[AUTH] User login: %s (%s)", displayName, discordUser.ID)
	}
	profile.LastSeen = time.Now().UnixMilli()
	h.mu.Unlock()

	h.markUsersDirty()

	// Generate short-lived auth code (30 second TTL, single-use)
	authCode := generateAuthCode()
	h.mu.Lock()
	h.authCodes[authCode] = &AuthCode{
		Code:      authCode,
		UserID:    discordUser.ID,
		ExpiresAt: time.Now().Add(30 * time.Second).Unix(),
		Used:      false,
	}
	h.mu.Unlock()

	// Redirect back to frontend with auth code (NOT the JWT)
	http.Redirect(w, r, "/?auth_code="+authCode, http.StatusTemporaryRedirect)
}

// handleAuthExchange exchanges a short-lived auth code for a JWT
func (h *Hub) handleAuthExchange(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Code == "" {
		http.Error(w, "Missing auth code", http.StatusBadRequest)
		return
	}

	// Validate and consume auth code
	h.mu.Lock()
	ac, ok := h.authCodes[req.Code]
	if ok {
		if ac.Used || time.Now().Unix() > ac.ExpiresAt {
			delete(h.authCodes, req.Code)
			ok = false
		} else {
			ac.Used = true
			delete(h.authCodes, req.Code)
		}
	}
	h.mu.Unlock()

	if !ok {
		http.Error(w, "Invalid or expired auth code", http.StatusBadRequest)
		return
	}

	// Look up user
	h.mu.RLock()
	profile, exists := h.users[ac.UserID]
	h.mu.RUnlock()

	if !exists {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	// Generate JWT with JTI for revocation support
	jti := generateJTI()
	claims := JWTClaims{
		Sub:      profile.DiscordID,
		Username: profile.Username,
		Avatar:   profile.AvatarURL,
		Exp:      time.Now().Add(24 * time.Hour).Unix(),
		Iat:      time.Now().Unix(),
		Jti:      jti,
	}

	token, err := signJWT(claims, h.jwtSecret)
	if err != nil {
		http.Error(w, "Token generation failed", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"token":   token,
		"profile": profile,
	})
}

// handleAuthLogout revokes the current JWT
func (h *Hub) handleAuthLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	token := r.Header.Get("Authorization")
	if strings.HasPrefix(token, "Bearer ") {
		token = token[7:]
	}
	if token == "" {
		http.Error(w, "No token provided", http.StatusUnauthorized)
		return
	}

	claims, err := verifyJWT(token, h.jwtSecret)
	if err != nil {
		http.Error(w, "Invalid token", http.StatusUnauthorized)
		return
	}

	if claims.Jti != "" {
		h.revokeToken(claims.Jti, claims.Exp)
		log.Printf("[AUTH] Token revoked for user %s (jti: %s)", claims.Sub, claims.Jti)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "logged out"})
}

func (h *Hub) handleAuthMe(w http.ResponseWriter, r *http.Request) {
	token := r.Header.Get("Authorization")
	if strings.HasPrefix(token, "Bearer ") {
		token = token[7:]
	}
	if token == "" {
		token = r.URL.Query().Get("token")
	}

	if token == "" {
		http.Error(w, "No token provided", http.StatusUnauthorized)
		return
	}

	claims, err := verifyJWT(token, h.jwtSecret)
	if err != nil {
		http.Error(w, "Invalid token: "+err.Error(), http.StatusUnauthorized)
		return
	}

	if h.isTokenRevoked(claims.Jti) {
		http.Error(w, "Token has been revoked", http.StatusUnauthorized)
		return
	}

	h.mu.RLock()
	profile, ok := h.users[claims.Sub]
	h.mu.RUnlock()

	if !ok {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(profile)
}

func (h *Hub) handleAuthStatus(w http.ResponseWriter, r *http.Request) {
	// Public endpoint â€” tells frontend if Discord OAuth is configured
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"discord_enabled": h.discordClientID != "",
	})
}

// --- Admin: Set user badge ---

func (h *Hub) handleAdminSetBadge(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		DiscordID string `json:"discordId"`
		Badge     string `json:"badge"`
		ChatColor string `json:"chatColor"`
		IsAdmin   bool   `json:"isAdmin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	h.mu.Lock()
	profile, ok := h.users[req.DiscordID]
	if ok {
		if req.Badge != "" {
			profile.Badge = stripHTML(req.Badge)
		}
		if req.ChatColor != "" {
			if !hexColorRegex.MatchString(req.ChatColor) {
				h.mu.Unlock()
				http.Error(w, "Invalid chat color format. Must be #RRGGBB hex.", http.StatusBadRequest)
				return
			}
			profile.ChatColor = req.ChatColor
		}
		profile.IsAdmin = req.IsAdmin
	}
	h.mu.Unlock()

	if !ok {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	h.markUsersDirty()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(profile)
}

// --- Clip Handlers ---

func (h *Hub) handleClipCreate(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Rate limit clip creation (1 per 10 seconds per IP)
	clipAddr := r.Header.Get("X-Real-IP")
	if clipAddr == "" {
		clipAddr = r.RemoteAddr
	}
	if !h.clipLimiter.Allow(clipAddr) {
		http.Error(w, "Too many clip requests. Try again in 10 seconds.", http.StatusTooManyRequests)
		return
	}

	// Auth optional but tracked
	username := "Anonymous"
	userID := ""
	token := r.Header.Get("Authorization")
	if strings.HasPrefix(token, "Bearer ") {
		token = token[7:]
	}
	if token != "" {
		if claims, err := verifyJWT(token, h.jwtSecret); err == nil {
			h.mu.RLock()
			if u, ok := h.users[claims.Sub]; ok {
				username = u.Username
				userID = u.DiscordID
			}
			h.mu.RUnlock()
		}
	}

	var req struct {
		Room  string `json:"room"`
		Title string `json:"title"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	title := stripHTML(strings.TrimSpace(req.Title))
	if title == "" {
		title = fmt.Sprintf("Clip by %s", username)
	}
	if len(title) > 100 {
		title = title[:100]
	}
	if req.Room == "" {
		req.Room = "live/stream"
	}

	h.mu.Lock()
	h.clipCounter++
	clip := Clip{
		ID:        fmt.Sprintf("clip_%d", h.clipCounter),
		Room:      req.Room,
		UserID:    userID,
		Username:  username,
		Title:     title,
		Timestamp: time.Now().UnixMilli(),
		Duration:  30,
		CreatedAt: time.Now().UnixMilli(),
	}
	if len(h.clips) >= maxClips {
		h.clips = h.clips[1:]
	}
	h.clips = append(h.clips, clip)
	h.mu.Unlock()

	log.Printf("[CLIP] Created: %s by %s", clip.ID, username)

	// Broadcast clip notification
	h.broadcastMessage(WSMessage{
		Type:       "alert",
		Text:       fmt.Sprintf("âœ‚ %s clipped: %s", username, title),
		AlertLevel: "info",
		Timestamp:  time.Now().UnixMilli(),
	})

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(clip)
}

func (h *Hub) handleClipList(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	result := make([]Clip, len(h.clips))
	copy(result, h.clips)
	h.mu.RUnlock()

	// Reverse (newest first)
	for i, j := 0, len(result)-1; i < j; i, j = i+1, j-1 {
		result[i], result[j] = result[j], result[i]
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"clips": result,
		"count": len(result),
	})
}

// --- Discord Webhook Notification ---

func (h *Hub) sendLiveNotification() {
	if h.discordWebhook == "" || h.liveNotified {
		return
	}
	h.liveNotified = true

	payload := map[string]interface{}{
		"content": "ðŸ”´ **VoidCast is LIVE!** \nâ—ˆ " + h.streamTitle + "\nâ–¶ https://live.voidsecurity.tech",
		"embeds": []map[string]interface{}{
			{
				"title":       h.streamTitle,
				"url":         "https://live.voidsecurity.tech",
				"color":       8078079, // #7b2dff
				"description": "The void is broadcasting. Connect now.",
				"footer":      map[string]string{"text": "VoidCast v0.5"},
			},
		},
	}

	data, _ := json.Marshal(payload)
	resp, err := http.Post(h.discordWebhook, "application/json", strings.NewReader(string(data)))
	if err != nil {
		log.Printf("[WEBHOOK] Failed to send: %v", err)
		return
	}
	defer resp.Body.Close()
	log.Printf("[WEBHOOK] Live notification sent (status: %d)", resp.StatusCode)
}

// --- Phase 4: VOD Handlers ---

func (h *Hub) handleVODList(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	vods := h.scanRecordings()

	// Optional room filter
	room := r.URL.Query().Get("room")
	if room != "" {
		filtered := make([]VODEntry, 0)
		for _, v := range vods {
			if v.Room == room {
				filtered = append(filtered, v)
			}
		}
		vods = filtered
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"vods":  vods,
		"count": len(vods),
	})
}

func (h *Hub) scanRecordings() []VODEntry {
	vods := make([]VODEntry, 0)

	// Walk recordings directory: /recordings/<path>/<date_time>.mp4
	err := filepath.Walk(recordingsDir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil // skip errors
		}
		if info.IsDir() {
			return nil
		}
		// Only include media files
		ext := strings.ToLower(filepath.Ext(path))
		if ext != ".mp4" && ext != ".fmp4" && ext != ".ts" {
			return nil
		}

		relPath, _ := filepath.Rel(recordingsDir, path)
		relPath = filepath.ToSlash(relPath)

		// Extract room from path (e.g., "live/stream/2026-03-19_20-00-00.mp4")
		parts := strings.Split(relPath, "/")
		room := ""
		filename := info.Name()
		if len(parts) >= 3 {
			room = parts[0] + "/" + parts[1]
		} else if len(parts) == 2 {
			room = parts[0]
		}

		// Parse date from filename
		dateStr := strings.TrimSuffix(filename, ext)
		createdAt := info.ModTime()

		roomTitle := room
		if name, ok := roomNames[room]; ok {
			roomTitle = name
		}

		vod := VODEntry{
			ID:        fmt.Sprintf("%x", sha256.Sum256([]byte(relPath)))[:12],
			Room:      room,
			Title:     fmt.Sprintf("%s - %s", roomTitle, createdAt.Format("Jan 2, 2006 3:04 PM")),
			Filename:  filename,
			Path:      "/vod/" + relPath,
			Size:      info.Size(),
			CreatedAt: createdAt.UnixMilli(),
			Date:      dateStr,
		}
		vods = append(vods, vod)
		return nil
	})

	if err != nil {
		log.Printf("[VOD] Scan error: %v", err)
	}

	// Sort by newest first
	sort.Slice(vods, func(i, j int) bool {
		return vods[i].CreatedAt > vods[j].CreatedAt
	})

	return vods
}

// --- Phase 4: Schedule Handlers ---

func (h *Hub) handleScheduleList(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	// Return only future + ongoing events
	now := time.Now().UnixMilli()
	upcoming := make([]ScheduleEntry, 0)
	for _, s := range h.schedule {
		endTime := s.StartsAt + int64(s.Duration)*60*1000
		if endTime > now {
			upcoming = append(upcoming, s)
		}
	}
	h.mu.RUnlock()

	// Sort by start time
	sort.Slice(upcoming, func(i, j int) bool {
		return upcoming[i].StartsAt < upcoming[j].StartsAt
	})

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"schedule": upcoming,
		"count":    len(upcoming),
	})
}

func (h *Hub) handleAdminScheduleAdd(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		Title       string `json:"title"`
		Description string `json:"description"`
		Room        string `json:"room"`
		StartsAt    int64  `json:"startsAt"` // unix ms
		Duration    int    `json:"duration"`  // minutes
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	req.Title = stripHTML(strings.TrimSpace(req.Title))
	req.Description = stripHTML(strings.TrimSpace(req.Description))
	if req.Title == "" || req.StartsAt == 0 {
		http.Error(w, "Title and startsAt required", http.StatusBadRequest)
		return
	}
	if req.Duration <= 0 {
		req.Duration = 60
	}
	if req.Duration > 720 {
		req.Duration = 720
	}
	if req.Room == "" {
		req.Room = "live/stream"
	}

	startTime := time.UnixMilli(req.StartsAt)

	h.mu.Lock()
	h.scheduleCounter++
	entry := ScheduleEntry{
		ID:          fmt.Sprintf("sched_%d", h.scheduleCounter),
		Title:       req.Title,
		Description: req.Description,
		Room:        req.Room,
		StartsAt:    req.StartsAt,
		Duration:    req.Duration,
		Date:        startTime.Format("Jan 2, 2006"),
		Time:        startTime.Format("3:04 PM EST"),
	}
	h.schedule = append(h.schedule, entry)
	h.mu.Unlock()

	log.Printf("[ADMIN] Schedule added: %s at %s", entry.Title, entry.Date)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(entry)
}

func (h *Hub) handleAdminScheduleRemove(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	h.mu.Lock()
	found := false
	for i, s := range h.schedule {
		if s.ID == req.ID {
			h.schedule = append(h.schedule[:i], h.schedule[i+1:]...)
			found = true
			break
		}
	}
	h.mu.Unlock()

	if !found {
		http.Error(w, "Not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok", "removed": req.ID})
}

// --- Phase 4: Room Handlers ---

func (h *Hub) handleRoomList(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	h.mu.RLock()
	paths := h.cachedPaths
	h.mu.RUnlock()

	// Build room list â€” include all known rooms, mark which are live
	knownRooms := []string{"live/stream", "live/music", "live/ctf"}
	rooms := make([]RoomInfo, 0)

	for _, roomPath := range knownRooms {
		name := roomPath
		if n, ok := roomNames[roomPath]; ok {
			name = n
		}

		room := RoomInfo{
			Name:  name,
			Path:  roomPath,
			Live:  false,
			Title: name,
		}

		// Check if this path is active in MediaMTX
		for _, p := range paths {
			if p.Name == roomPath && p.Source != nil && p.Source.Type != "" {
				room.Live = true
				room.Viewers = len(p.Readers)
				break
			}
		}

		rooms = append(rooms, room)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"rooms": rooms,
		"count": len(rooms),
	})
}

// --- Main ---

func main() {
	hub := NewHub()

	// Validate JWT secret on startup
	validateJWTSecret(hub)

	go hub.Run()
	go hub.PollMediaMTX()
	go hub.CleanExpiredBans()
	go hub.TrackViewerHistory()
	go hub.cleanupRevokedTokens()
	go hub.persistUsersLoop()
	go hub.cleanupAuthCodes()

	// Graceful shutdown - flush users on SIGTERM/SIGINT
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)
	go func() {
		<-sigChan
		log.Println("[SHUTDOWN] Flushing user data...")
		hub.flushUsers()
		log.Println("[SHUTDOWN] Done. Exiting.")
		os.Exit(0)
	}()

	mux := http.NewServeMux()
	mux.HandleFunc("/api/status", hub.handleStatus)
	mux.HandleFunc("/api/mode", hub.handleMode)
	mux.HandleFunc("/ws", hub.handleWS)

	// Admin endpoints
	mux.HandleFunc("/api/admin/stats", hub.adminAuth(hub.handleAdminStats))
	mux.HandleFunc("/api/admin/listeners", hub.adminAuth(hub.handleAdminListeners))
	mux.HandleFunc("/api/admin/stream", hub.adminAuth(hub.handleAdminStream))
	mux.HandleFunc("/api/admin/chat/clear", hub.adminAuth(hub.handleAdminChatClear))
	mux.HandleFunc("/api/admin/chat/slowmode", hub.adminAuth(hub.handleAdminSlowMode))
	mux.HandleFunc("/api/admin/ban", hub.adminAuth(hub.handleAdminBan))
	mux.HandleFunc("/api/admin/unban", hub.adminAuth(hub.handleAdminUnban))
	mux.HandleFunc("/api/admin/bans", hub.adminAuth(hub.handleAdminBanList))
	mux.HandleFunc("/api/admin/title", hub.adminAuth(hub.handleAdminTitle))
	mux.HandleFunc("/api/admin/history", hub.adminAuth(hub.handleAdminHistory))
	mux.HandleFunc("/api/admin/poll/create", hub.adminAuth(hub.handleAdminPollCreate))
	mux.HandleFunc("/api/admin/poll/close", hub.adminAuth(hub.handleAdminPollClose))
	mux.HandleFunc("/api/admin/poll/status", hub.adminAuth(hub.handleAdminPollStatus))
	mux.HandleFunc("/api/admin/alert", hub.adminAuth(hub.handleAdminAlert))
	mux.HandleFunc("/api/admin/viewers/history", hub.adminAuth(hub.handleAdminViewerHistory))
	mux.HandleFunc("/api/admin/schedule/add", hub.adminAuth(hub.handleAdminScheduleAdd))
	mux.HandleFunc("/api/admin/schedule/remove", hub.adminAuth(hub.handleAdminScheduleRemove))

	mux.HandleFunc("/api/admin/badge", hub.adminAuth(hub.handleAdminSetBadge))

	// Public Phase 4 endpoints
	mux.HandleFunc("/api/vods", hub.handleVODList)
	mux.HandleFunc("/api/schedule", hub.handleScheduleList)
	mux.HandleFunc("/api/rooms", hub.handleRoomList)

	// Phase 5: Auth endpoints
	mux.HandleFunc("/api/auth/discord", hub.handleAuthDiscord)
	mux.HandleFunc("/api/auth/callback", hub.handleAuthCallback)
	mux.HandleFunc("/api/auth/exchange", hub.handleAuthExchange)
	mux.HandleFunc("/api/auth/logout", hub.handleAuthLogout)
	mux.HandleFunc("/api/auth/me", hub.handleAuthMe)
	mux.HandleFunc("/api/auth/status", hub.handleAuthStatus)

	// Phase 5: Clip endpoints
	mux.HandleFunc("/api/clips", hub.handleClipList)
	mux.HandleFunc("/api/clips/create", hub.handleClipCreate)

	log.Println("[VOIDCAST] API starting on :8080")
	if err := http.ListenAndServe(":8080", corsMiddleware(mux)); err != nil {
		log.Fatal(err)
	}
}
