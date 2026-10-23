from collections import defaultdict, deque
from dataclasses import dataclass, field
from threading import Lock
from time import monotonic


@dataclass
class InMemoryRateLimiter:
    max_attempts: int
    window_seconds: int
    _attempts: dict[str, deque[float]] = field(default_factory=lambda: defaultdict(deque))
    _lock: Lock = field(default_factory=Lock)

    def hit(self, key: str) -> bool:
        now = monotonic()
        with self._lock:
            attempts = self._attempts[key]
            while attempts and now - attempts[0] > self.window_seconds:
                attempts.popleft()
            if len(attempts) >= self.max_attempts:
                return False
            attempts.append(now)
            return True

    def reset(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)


login_rate_limiter = InMemoryRateLimiter(max_attempts=5, window_seconds=60)
