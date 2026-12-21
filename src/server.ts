import { createServer } from 'node:http';
import { createYoga, createSchema } from 'graphql-yoga';
import { config } from './config.js';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers.js';

const yoga = createYoga({ schema: createSchema({ typeDefs, resolvers }) });

createServer(yoga).listen(config.port, () => {
  console.log(`GraphQL server ready at http://localhost:${config.port}/graphql`);
});
