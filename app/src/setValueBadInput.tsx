import React from 'react';
import { useForm } from 'react-hook-form';

const SetValueBadInput = () => {
  const { register, setValue, reset } = useForm<{ age: string }>();

  return (
    <form>
      <input type="number" {...register('age')} placeholder="age" />
      <button type="button" id="setValue" onClick={() => setValue('age', '')}>
        set value
      </button>
      <button type="button" id="reset" onClick={() => reset({ age: '' })}>
        reset
      </button>
    </form>
  );
};

export default SetValueBadInput;
