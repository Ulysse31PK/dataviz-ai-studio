import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FormSubmitProps {
  isLoading?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormSubmit({
  isLoading,
  children,
  className,
}: FormSubmitProps) {
  return (
    <Button type="submit" disabled={isLoading} className={className}>
      {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {children}
    </Button>
  );
}
