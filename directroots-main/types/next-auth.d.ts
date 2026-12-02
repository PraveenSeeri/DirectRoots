import "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      name?: string | null
      email?: string | null
      role: string
      farmName?: string | null
      profileImage?: string | null
    }
  }

  interface User {
    id: string
    role: string
    farmName?: string | null
    profileImage?: string | null
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string
    role: string
    farmName?: string | null
    profileImage?: string | null
  }
}