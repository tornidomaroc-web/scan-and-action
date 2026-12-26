'use strict';

// ============================================================================
// THE ONE GUARD OF EVERY TEST FILE THAT WRITES TO A REAL POSTGRES.
// ============================================================================
// An allowlist on purpose: a list of forbidden hosts misses the next address.
//
// Plain CommonJS on purpose: the guard has to throw inside vi.hoisted, before
// anything is imported, and only require() is available there. CI's Node cannot
// require() a .ts file.
// ============================================================================

const LOCAL_HOSTS = ['127.0.0.1', 'localhost'];

/**
 * The database address in the environment variable `name`, or undefined when it
 * is unset or empty (the caller then skips its tests). Throws unless the address
 * names this machine. The error never contains the address: it can hold a password.
 *
 * @param {string} name
 * @returns {string | undefined}
 */
function localTestDatabaseUrl(name) {
  const url = process.env[name];
  if (!url) return undefined;

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${name} is not a valid URL. Aborting: these tests write to the database.`);
  }
  // Prisma lets a ?host= parameter override the host in front of it.
  if (!LOCAL_HOSTS.includes(parsed.hostname) || parsed.searchParams.has('host')) {
    throw new Error(
      `${name} must point at this machine: host 127.0.0.1 or localhost, and no "host" parameter. ` +
        'Aborting: these tests write to the database.'
    );
  }
  return url;
}

module.exports = { localTestDatabaseUrl };
