select cron.schedule('flysea-revista','*/5 * * * *','select flysea_revista.poll()');
