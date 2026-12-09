export const retryQuery = async <R>(
  queryFn: () => Promise<R>, // Function to execute the query
  retries: number, // Number of retries
  delayMs: number, // Delay between retries
): Promise<R> => {
  let attempt = 0;

  const retry = async (): Promise<R> => {
    try {
      return await queryFn(); // Try executing the query
    } catch (error) {
      if (attempt < retries) {
        attempt++;
        await new Promise((resolve) => setTimeout(resolve, delayMs)); // Wait before retry
        return retry(); // Retry the query
      } else {
        throw error; // Throw error if retries exhausted
      }
    }
  };

  return retry(); // Initial call to retry function
};
