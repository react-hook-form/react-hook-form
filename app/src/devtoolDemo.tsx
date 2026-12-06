import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { DevTool } from 'react-hook-form/devtools';

type FormValues = {
  firstName: string;
  lastName: string;
  customInput: string;
};

const DevToolDemo = () => {
  React.useState(() => {
    localStorage.setItem(
      '__REACT_HOOK_FORM_DEVTOOLS__',
      JSON.stringify({ open: true, expanded: true }),
    );
  });
  const { register, control, handleSubmit } = useForm<FormValues>({
    defaultValues: { firstName: '', lastName: '', customInput: '' },
  });

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#000',
        padding: '130px 0 0 103px',
        overflow: 'auto',
      }}
    >
      <form
        onSubmit={handleSubmit(() => {})}
        style={{ maxWidth: 600, fontFamily: 'sans-serif' }}
      >
        <label style={{ fontSize: 14, marginBottom: 18 }}>First Name</label>
        <input
          {...register('firstName')}
          style={{ height: 39, marginBottom: 30, border: 'none' }}
        />
        <label style={{ fontSize: 14, marginBottom: 18 }}>Last Name</label>
        <input
          {...register('lastName')}
          style={{ height: 39, marginBottom: 30, border: 'none' }}
        />
        <Controller
          control={control}
          name="customInput"
          render={({ field }) => <input type="hidden" {...field} />}
        />
        <button style={{ maxWidth: 600, height: 58 }}>Submit</button>
      </form>
      <DevTool control={control} />
    </div>
  );
};

export default DevToolDemo;
