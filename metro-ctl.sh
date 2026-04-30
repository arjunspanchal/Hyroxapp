#!/bin/bash
# Control the Hyrox Metro + API LaunchAgents.
# Usage: ./metro-ctl.sh {start|stop|restart|status|logs}

EXPO_PLIST="$HOME/Library/LaunchAgents/com.hyrox.expo.plist"
API_PLIST="$HOME/Library/LaunchAgents/com.hyrox.api.plist"
METRO_LOG_DIR="$HOME/Library/Logs/HyroxExpo"
API_LOG_DIR="$HOME/Library/Logs/HyroxApi"

start_all() {
  launchctl load "$EXPO_PLIST" 2>/dev/null && echo "Metro started." || echo "Metro already running."
  launchctl load "$API_PLIST"  2>/dev/null && echo "API started."   || echo "API already running."
}

stop_all() {
  launchctl unload "$EXPO_PLIST" 2>/dev/null && echo "Metro stopped."
  launchctl unload "$API_PLIST"  2>/dev/null && echo "API stopped."
}

case "${1:-status}" in
  start)   start_all ;;
  stop)    stop_all ;;
  restart)
    stop_all
    sleep 1
    pkill -f "expo start" 2>/dev/null
    pkill -f "metro" 2>/dev/null
    pkill -f "tsx watch" 2>/dev/null
    sleep 2
    start_all
    ;;
  status)
    echo "== Agents =="
    launchctl list | grep -E "hyrox\.(expo|api)" || echo "(none loaded)"
    echo "== Endpoints =="
    curl -s -o /dev/null -w "Metro  (8081): HTTP %{http_code}\n" --max-time 3 http://localhost:8081/status 2>&1
    curl -s -o /dev/null -w "API   (3001): HTTP %{http_code}\n" --max-time 3 http://localhost:3001/health 2>&1
    ;;
  logs)
    tail -f "$METRO_LOG_DIR/metro.out.log" "$METRO_LOG_DIR/metro.err.log" \
            "$API_LOG_DIR/api.out.log"    "$API_LOG_DIR/api.err.log"
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|status|logs}"
    exit 1
    ;;
esac
