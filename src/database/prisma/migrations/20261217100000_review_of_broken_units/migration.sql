-- A unit whose translation comes out broken no longer fails its language: it is left empty and listed for review. Both columns are added with a constant default, which PostgreSQL stores without rewriting the tables.
ALTER TABLE "translation"."block" ADD COLUMN "broken" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "translation"."target" ADD COLUMN "review" JSONB NOT NULL DEFAULT '[]';
