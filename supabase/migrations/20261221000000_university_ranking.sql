-- The university's place in whichever ranking the user follows. Typed by the user, never looked up.
alter table app.university add column ranking integer check (ranking between 1 and 10000);
