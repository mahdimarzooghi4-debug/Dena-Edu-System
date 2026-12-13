\\set ON_ERROR_STOP on
\\getenv app_role DENA_APP_DB_USER
\\getenv app_password DENA_APP_DB_PASSWORD

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'app_role', :'app_password') \\gexec
