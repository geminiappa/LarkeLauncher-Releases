CREATE TABLE IF NOT EXISTS friend_requests (sender TEXT NOT NULL, recipient TEXT NOT NULL, created BIGINT NOT NULL, PRIMARY KEY(sender,recipient));
CREATE TABLE IF NOT EXISTS friendships (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS presence (user_id TEXT NOT NULL, source TEXT NOT NULL, last_seen BIGINT NOT NULL, PRIMARY KEY(user_id,source));
CREATE TABLE IF NOT EXISTS game_activity (token TEXT PRIMARY KEY, instance_name TEXT NOT NULL);
