const profileFields = 'id,display_name,role,active';

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export function createAuthService(client) {
  async function activeProfile(user) {
    if (!user?.id) return null;
    const { data, error } = await client.from('profiles')
      .select(profileFields).eq('id', user.id).maybeSingle();
    if (error) throw new AuthError('profile_unavailable', 'Không đọc được hồ sơ nội bộ.');
    if (data?.id !== user.id || !data.active || !['staff', 'admin'].includes(data.role)) {
      return null;
    }
    return { id: data.id, email: user.email ?? null, displayName: data.display_name, role: data.role };
  }

  async function signOut() {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw new AuthError('sign_out_failed', 'Không thể kết thúc phiên đăng nhập.');
  }

  return {
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data?.session || !data.user) {
        throw new AuthError('sign_in_failed', 'Không thể đăng nhập.');
      }
      let member;
      try {
        member = await activeProfile(data.user);
      } catch (profileError) {
        await signOut();
        throw profileError;
      }
      if (!member) {
        await signOut();
        throw new AuthError('profile_required', 'Tài khoản chưa có hồ sơ nội bộ đang hoạt động.');
      }
      return member;
    },

    async currentMember() {
      const { data, error } = await client.auth.getUser();
      if (error) {
        if (error.name === 'AuthSessionMissingError' || [401, 403].includes(error.status)) return null;
        throw new AuthError('session_unavailable', 'Không thể xác minh phiên đăng nhập.');
      }
      return activeProfile(data?.user);
    },

    signOut,
  };
}
