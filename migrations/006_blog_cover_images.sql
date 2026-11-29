-- Apply once to a database that already has the original 004 blog_posts table.
ALTER TABLE blog_posts
    ADD COLUMN cover_image_url VARCHAR(255) NULL,
    ADD COLUMN published_cover_image_url VARCHAR(255) NULL;
