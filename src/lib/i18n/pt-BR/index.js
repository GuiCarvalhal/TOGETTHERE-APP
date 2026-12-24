// Português (Brasil) dictionary, assembled from the domain modules beside it. Keys are
// merged into one flat object, so every surface keeps reading t('ns.key').
import core from './core';
import home from './home';
import journey from './journey';
import expenses from './expenses';
import people from './people';
import trip from './trip';
import misc from './misc';

export const ptBR = {
  ...core,
  ...home,
  ...journey,
  ...expenses,
  ...people,
  ...trip,
  ...misc,
};
