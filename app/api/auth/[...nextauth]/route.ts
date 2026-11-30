import NextAuth from 'next-auth'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

export const dynamic = 'force-dynamic'

const handler = NextAuth({
  providers: [], // Ajoutez vos fournisseurs ici si nécessaire
  callbacks: {
    async session({ session }) {
      const supabase = createRouteHandlerClient({ cookies })
      const { data: { user } } = await supabase.auth.getUser()
      session.user = user
        ? {
            name: (user.user_metadata?.full_name as string | undefined) ?? null,
            email: user.email ?? null,
            image: (user.user_metadata?.avatar_url as string | undefined) ?? null,
          }
        : undefined
      return session
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
})

export { handler as GET, handler as POST }
