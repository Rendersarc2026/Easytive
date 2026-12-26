// Until launch, nothing in server/ may reach a database that is not on this
// machine: the live site's data is one wrong URL away. The API, the Prisma CLI
// and the seed all call this first. Phase 7 replaces it, deliberately.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
// Named too, because an SSH tunnel can put a remote server on localhost.
const LOCAL_DATABASES = new Set(["easytive_dev", "easytive_test"]);
// pg lets query parameters such as ?host= override the URL, so only known ones pass.
const ALLOWED_PARAMS = new Set(["schema", "sslmode"]);

/** Throws unless `url` is one of the local store databases. Never repeats the URL: it holds a password. */
export function assertLocalDatabase(url: string): void {
  const refuse = (why: string): never => {
    throw new Error(`Refusing to start: DATABASE_URL must be the local easytive_dev or easytive_test database (${why}).`);
  };

  if (!URL.canParse(url)) refuse("not a valid URL");
  const { protocol, hostname, pathname, searchParams } = new URL(url);
  if (protocol !== "postgresql:" && protocol !== "postgres:") refuse("not a Postgres URL");
  if (!LOCAL_HOSTS.has(hostname)) refuse("the host is not this machine");
  if (!LOCAL_DATABASES.has(pathname.slice(1))) refuse("unexpected database name");
  for (const name of searchParams.keys()) {
    if (!ALLOWED_PARAMS.has(name)) refuse("unexpected query parameter");
  }
}
