import React from 'react';
import { useForm } from 'react-hook-form';
import { field } from 'react-hook-form/macro';

type FormValues = {
  username: string;
  email: string;
};

export default function App() {
  const form = useForm<FormValues>();
  const onSubmit = (data: FormValues) => {
    alert(JSON.stringify(data));
  };

  return (
    <div className="App">
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <div>
          <label htmlFor="username">Username</label>
          <input
            id="username"
            {...field(form, 'username')}
            required
            minLength={3}
          />
        </div>

        <div>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" {...field(form, 'email')} required />
        </div>
        <button type="submit">Submit</button>
      </form>
    </div>
  );
}
