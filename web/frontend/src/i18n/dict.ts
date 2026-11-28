// Dict<T> is a dictionary with exactly the keys of T (the English one),
// every value a string: the Chinese dictionary is typed with it, so a key
// missing from it (or one it has that English does not) fails the build.
export type Dict<T> = { [K in keyof T]: T[K] extends string ? string : Dict<T[K]> }
