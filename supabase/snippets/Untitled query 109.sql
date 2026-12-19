update app.role set role = 'admin'
where user_id = (select id from auth.users where email = 'demo.germany@example.com');