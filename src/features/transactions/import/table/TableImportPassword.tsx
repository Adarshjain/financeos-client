'use client';

import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { TextField } from '@/components/ds/TextField/TextField';

import type { PasswordIssue } from './tableImportModel';

/** The password box for a locked Excel file; "Try again" reads the file with it. */
export function TableImportPassword({
  password,
  onPasswordChange,
  issue,
  onSubmit,
}: {
  password: string;
  onPasswordChange: (value: string) => void;
  issue: PasswordIssue | null;
  onSubmit: () => void;
}) {
  return (
    <form
      className="flex flex-col gap-space-8"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <TextField
        type="password"
        label="File password"
        value={password}
        onChange={(e) => onPasswordChange(e.target.value)}
        error={issue === 'wrong' ? "That password didn't work." : undefined}
      />
      <div>
        <Button type="submit" size="sm" disabled={!password}>
          Try again
        </Button>
      </div>
    </form>
  );
}
