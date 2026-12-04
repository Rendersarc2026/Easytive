-- The author's (doctor's) photo, shown in the round avatar beside their name
-- on the article. A storage bucket key like cover_key (uploads/<year>/<uuid>.<ext>),
-- served at /media/<key>. Null means "no photo": the article shows the plain
-- silhouette avatar instead. Removing a photo only clears this column; the
-- object stays in the bucket.

alter table easytive.blog_posts add column author_photo_key text;
