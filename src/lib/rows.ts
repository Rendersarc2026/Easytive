// How many rows the admin's tables show. Chosen under any table and kept on this
// device for all of them (src/app/admin/(panel)/rows-select.tsx writes the cookie).

import { PAGE_SIZE, PAGE_SIZES } from "../../server/src/shared/pages.ts";

export const ROWS_COOKIE = "admin-rows";

/** The cookie can hold anything: only a size on offer counts. */
export const readRows = (value: string | undefined): number => PAGE_SIZES.find((size) => String(size) === value) ?? PAGE_SIZE;
