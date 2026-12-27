import { useEffect, useRef, useState } from 'react';

import { Button, Field, Textarea, tokens } from '@fluentui/react-components';
import { Checkmark20Regular, Copy20Regular } from '@fluentui/react-icons';
import { useTranslation } from 'react-i18next';

import { Stack } from '@/components/ui';

type Props = { value: string; label: string; copyLabel: string; testId?: string };

export function CopyableOutput({ value, label, copyLabel, testId }: Props) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Let users copy the selection themselves if the browser blocks both APIs.
      field.current?.focus();
      field.current?.select();
      try {
        if (!document.execCommand?.('copy')) return;
      } catch {
        return;
      }
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Stack gap={tokens.spacingHorizontalS}>
      <Field label={label}>
        <Textarea
          ref={field}
          readOnly
          value={value}
          rows={2}
          resize="none"
          textarea={{ style: { fontFamily: 'monospace' } }}
          data-testid={testId}
        />
      </Field>
      <Button icon={copied ? <Checkmark20Regular /> : <Copy20Regular />} onClick={copy}>
        {copied ? t('sync.copied') : copyLabel}
      </Button>
    </Stack>
  );
}
