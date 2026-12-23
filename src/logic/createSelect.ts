
            matchesScope(names, data.name, scoped.name) &&
              props.callback(scoped);
          },
        });
      },
      map: <T, R>(
        fields: T[],
        callback: (
          field: T,
          selection: unknown,
          index: number,
          fields: T[],
          origin: unknown,
        ) => R,
      ) =>
        fields.map((field, index) =>
          callback(field, selectName(String(index)), index, fields, selection),
        ),
      narrow: self,
      cast: self,
    };

    scope.resolve = resolve;
    scope.getValues = selection.getValues;

    return selection;
  };

  return (getSelection('') as { select: unknown }).select as UseFormSelect<
    TFieldValues,
    TContext,
    TTransformedValues
  >;
};
