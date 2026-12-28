import React from 'react';
import { useForm } from 'react-hook-form';

export default function App() {
  const {
    register,
    formState: { errors },
    getValues,
    handleSubmit,
  } = useForm<{
    password: string;
    passwordConfirmation: string;
  }>();

  return (
    <div className="App">
      <h1>getValues - Compare Field Values</h1>
      <form onSubmit={handleSubmit(() => console.log('Passwords match!'))}>
        <label>New Password: </label>
        <input
          type="password"
          {...register('password', { required: 'Password is required!' })}
        />
        {errors.password && <p>{errors.password.message}</p>}

        <label>Confirm Password: </label>
        <input
          type="password"
          {...register('passwordConfirmation', {
            required: 'Please confirm password!',
            validate: {
              matchesPreviousPassword: (value) => {
                const { password } = getValues();
                return password === value || 'Passwords should match!';
              },
            },
          })}
        />
        {errors.passwordConfirmation && (
          <p>{errors.passwordConfirmation.message}</p>
        )}

        <button type="submit">Trigger</button>
      </form>
    </div>
  );
}
