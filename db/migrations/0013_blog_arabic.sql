-- Arabic version of a post, shown at /ar/journal/<slug>. The slug, date, cover
-- and doctor photo are shared with the English one. A post appears on the Arabic
-- site once it has both an Arabic title and Arabic text; until then it is left
-- out. An empty author, qualifications or registration falls back to the English.

alter table easytive.blog_posts
  add column title_ar text not null default '',
  add column subtitle_ar text not null default '',
  add column subtitle_note_ar text not null default '',
  add column tag_ar text not null default '',
  add column author_ar text not null default '',
  add column author_qualifications_ar text not null default '',
  add column author_registration_ar text not null default '',
  add column body_ar text not null default '',
  add column review_note_ar text not null default '';
