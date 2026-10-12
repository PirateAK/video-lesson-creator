#!/usr/bin/env bash
# Video Lesson Creator — dev server (local-first tool; runs beside the instructor app)
cd "$(dirname "$0")"

if [ -f /usr/local/lib/workshop-devguard.sh ]; then
    source /usr/local/lib/workshop-devguard.sh
    devguard_acquire "${TOOL_PORT:-3032}"
fi

exec npm run dev -- --port "${TOOL_PORT:-3032}" --strictPort --host
