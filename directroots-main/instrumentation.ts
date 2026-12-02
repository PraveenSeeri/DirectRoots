import { assertProductionAuthSecret } from "@/lib/auth-secret"

export function register() {
  assertProductionAuthSecret()
}
