-- Create news_reads table to track which users have read which news
CREATE TABLE IF NOT EXISTS news_reads (
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    news_id INTEGER REFERENCES news(id) ON DELETE CASCADE,
    read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, news_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_news_reads_user ON news_reads(user_id);
CREATE INDEX IF NOT EXISTS idx_news_reads_news ON news_reads(news_id);
