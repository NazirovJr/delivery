// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
const { execSync } = require("child_process");

const warn = (message: string) => process.stderr.write(`${message}\n`);

const commitMsg = execSync("cat .git/COMMIT_EDITMSG").toString().trim();
const pattern =
  /^(\w+) - (build|fix|refactor|revert|pull|style|test|translation|security|changeset|config) - (.+) - (v\d+(\.\d+)*)$/;

if (!pattern.test(commitMsg)) {
  warn("Invalid commit type or format.");
  warn(
    "Format should be: branch - subject (must be from [build|fix|refactor|revert|pull|style|test|translation|security|changeset|config]) - description - version",
  );
  process.exit(1);
}
const [, , , version] =
  commitMsg ?
    (commitMsg.match(pattern)?.slice(1) ?? ["", "", "", ""])
  : ["", "", "", ""];

// Get the last commit messageå
let lastCommitMsg: string | undefined;
try {
  lastCommitMsg = execSync("git log -1 --pretty=%B").toString().trim();
} catch {
  warn("Failed to get last commit message");
  process.exit(1);
}

if (lastCommitMsg) {
  const lastCommitMatch = lastCommitMsg.match(pattern);

  if (lastCommitMatch) {
    const [, , , lastVersion] = lastCommitMatch.slice(1);

    /*   if (description === lastDescription) {
      warn('Description must be different from the previous commit.');
      process.exit(1);
    } */

    if (version === lastVersion) {
      warn("Version must be different from the previous commit.");
      process.exit(1);
    }
  }
}

process.exit(0);
