'use client';

import {
  type DefaultError,
  type QueryKey,
  type UseMutationOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { toast } from 'sonner';

interface UseApiMutationOptions<TData, TError, TVariables>
  extends Omit<
    UseMutationOptions<TData, TError, TVariables>,
    'onSuccess' | 'onError'
  > {
  successMessage?: string;
  errorMessage?: string;
  invalidateKeys?: QueryKey[];
  onSuccess?: (data: TData, variables: TVariables, context: unknown) => void;
  onError?: (error: TError, variables: TVariables, context: unknown) => void;
}

function getApiErrorMessage(error: unknown): string {
  // Le backend retourne { success: false, error: { message, code, ... } }
  const axiosError = error as AxiosError<{ error?: { message?: string }; message?: string }>;
  return (
    axiosError?.response?.data?.error?.message ??
    axiosError?.response?.data?.message ??
    (error instanceof Error ? error.message : 'Une erreur est survenue')
  );
}

export function useApiMutation<
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
>(options: UseApiMutationOptions<TData, TError, TVariables>) {
  const queryClient = useQueryClient();
  const {
    successMessage,
    errorMessage,
    invalidateKeys,
    onSuccess: _onSuccess,
    onError: _onError,
    ...mutationOptions
  } = options;

  return useMutation<TData, TError, TVariables>({
    ...mutationOptions,
    onSuccess: async (data, variables, context) => {
      toast.dismiss('mutation-loading');
      if (successMessage) toast.success(successMessage);
      if (invalidateKeys) {
        await Promise.all(
          invalidateKeys.map((key) =>
            queryClient.invalidateQueries({ queryKey: key }),
          ),
        );
      }
      _onSuccess?.(data, variables, context);
    },
    onError: (error, variables, context) => {
      toast.dismiss('mutation-loading');
      toast.error(errorMessage ?? getApiErrorMessage(error));
      _onError?.(error, variables, context);
    },
  });
}
