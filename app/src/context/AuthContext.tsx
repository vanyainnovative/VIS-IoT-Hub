import React, { createContext, useEffect, useReducer, ReactNode } from 'react';
import * as authService from '../services/auth';
import { AuthState, AuthContextType, User } from '../types';

const initialState: AuthState = {
  isLoading: true,
  isSignedIn: false,
  user: null,
};

type AuthAction =
  | { type: 'RESTORE_TOKEN'; payload: { user: User | null; hasToken: boolean } }
  | { type: 'SIGN_IN'; payload: User }
  | { type: 'SIGN_OUT' }
  | { type: 'ERROR'; payload: string };

const authReducer = (state: AuthState, action: AuthAction): AuthState => {
  switch (action.type) {
    case 'RESTORE_TOKEN':
      return {
        ...state,
        isSignedIn: action.payload.hasToken,
        user: action.payload.user,
        isLoading: false,
      };
    case 'SIGN_IN':
      return {
        ...state,
        isSignedIn: true,
        user: action.payload,
        isLoading: false,
      };
    case 'SIGN_OUT':
      return {
        ...state,
        isSignedIn: false,
        user: null,
        isLoading: false,
      };
    default:
      return state;
  }
};

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Bootstrap the app
  useEffect(() => {
    const bootstrapAsync = async () => {
      try {
        const token = await authService.getStoredToken();
        const user = await authService.getStoredUser();

        if (token) {
          const isValid = await authService.verifyToken();
          if (isValid) {
            dispatch({ type: 'RESTORE_TOKEN', payload: { user, hasToken: true } });
          } else {
            // Token is invalid
            await authService.logout();
            dispatch({ type: 'RESTORE_TOKEN', payload: { user: null, hasToken: false } });
          }
        } else {
          dispatch({ type: 'RESTORE_TOKEN', payload: { user: null, hasToken: false } });
        }
      } catch (error) {
        console.error('Bootstrap error:', error);
        dispatch({ type: 'RESTORE_TOKEN', payload: { user: null, hasToken: false } });
      }
    };

    bootstrapAsync();
  }, []);

  const authContext: AuthContextType = {
    state,
    signIn: async (email: string, password: string) => {
      try {
        const response = await authService.login(email, password);
        dispatch({ type: 'SIGN_IN', payload: response.user });
      } catch (error) {
        throw error;
      }
    },
    signOut: async () => {
      try {
        await authService.logout();
        dispatch({ type: 'SIGN_OUT' });
      } catch (error) {
        console.error('Logout error:', error);
      }
    },
  };

  return <AuthContext.Provider value={authContext}>{children}</AuthContext.Provider>;
};
