# ticketing-sync

Para instalar dependencias:

```bash
bun install
```

To run:

```bash
bun run index.ts
```

To type check:

```bash
bun check
```

Para iniciar la base de datos:

```bash
docker compose up -d 
```

Para entrar en la base de datos:

```bash
docker exec -it sync-postgres psql -U ticketing_user -d ticketing
```

Inicializar las tablas con datos:

```bash
bun run ingest
```
Run `bun fmt` to format the code.

This project was created using `bun init` in bun v1.4.4. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.
