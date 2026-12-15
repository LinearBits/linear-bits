#!/usr/bin/env bash
# The unified LinearBits app build context, read from app-context.json beside this file.
# That file is the one list of what the root Dockerfile image is built from; ship.sh,
# stage-app-context.sh and .railway/railway.ts all read it, so a new
# workspace package or asset exclusion is added there once.
#
# load_app_context sets:
#   APP_CONTEXT_DIRS            directories copied into the context
#   APP_CONTEXT_FILES           single files copied into the context
#   APP_CONTEXT_EXCLUDED_TREES  repo-relative paths left out of the staged context
#
# The deploy scripts must not need Node to learn what they upload, so this reads
# the JSON a line at a time and expects one path per line, as the file is
# written. Any other layout, an unknown key or an empty list is an error: a
# deploy script never gets a partial list.
load_app_context() {
  local list_file key="" line
  local key_re='^  "([A-Za-z]+)": \[$'
  local path_re='^    "([A-Za-z0-9_.@-]+(/[A-Za-z0-9_.@-]+)*)",?$'
  list_file="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/app-context.json}"
  if [[ ! -r "$list_file" ]]; then
    echo "ERROR: the app build context list is missing: $list_file" >&2
    return 1
  fi
  APP_CONTEXT_DIRS=()
  APP_CONTEXT_FILES=()
  APP_CONTEXT_EXCLUDED_TREES=()
  while IFS= read -r line || [[ -n "$line" ]]; do
    if [[ "$line" == "{" || "$line" == "}" ]]; then
      continue
    elif [[ "$line" =~ $key_re ]]; then
      key="${BASH_REMATCH[1]}"
    elif [[ "$line" == "  ]" || "$line" == "  ]," ]]; then
      key=""
    elif [[ "$line" =~ $path_re && "$key" == directories ]]; then
      APP_CONTEXT_DIRS+=("${BASH_REMATCH[1]}")
    elif [[ "$line" =~ $path_re && "$key" == files ]]; then
      APP_CONTEXT_FILES+=("${BASH_REMATCH[1]}")
    elif [[ "$line" =~ $path_re && "$key" == excludedAppTrees ]]; then
      APP_CONTEXT_EXCLUDED_TREES+=("${BASH_REMATCH[1]}")
    else
      echo "ERROR: $list_file: expected one path per line, got: $line" >&2
      return 1
    fi
  done < "$list_file"
  if (( ${#APP_CONTEXT_DIRS[@]} == 0 || ${#APP_CONTEXT_FILES[@]} == 0 ||
        ${#APP_CONTEXT_EXCLUDED_TREES[@]} == 0 )); then
    echo "ERROR: $list_file must list directories, files and excludedAppTrees." >&2
    return 1
  fi
}
