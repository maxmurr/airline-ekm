#!/bin/sh
# Startup script for ops container: start Redis, then run the job

echo "Starting Redis server..."
redis-server --daemonize yes --bind 0.0.0.0 --port 6379

# Wait for Redis to be ready
echo "Waiting for Redis to be ready..."
for i in $(seq 1 30); do
  if redis-cli ping > /dev/null 2>&1; then
    echo "✓ Redis is ready"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "❌ Redis failed to start after 30 seconds"
    exit 1
  fi
  sleep 1
done

# Execute the command passed to the container
echo "Running: $*"
exec "$@"
