// The centred card shared by the login and accept-invite pages.
function AuthCard({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-center items-center h-screen bg-gray-50">
      <div className="w-full max-w-100 p-12 bg-white rounded-xl shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-4xl font-bold text-gray-900 my-2">Omnishop</h1>
          <p className="text-gray-600">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export default AuthCard;
